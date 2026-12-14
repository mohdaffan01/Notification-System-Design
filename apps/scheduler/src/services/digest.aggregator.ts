import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  createLogger,
  EVENT_TYPES,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PRIORITIES,
  NOTIFICATION_STATUSES,
  type ChannelJob,
  type DigestPendingItem,
} from '@notification-system/shared';
import { publishDigestJob } from '../config/kafka.js';
import { redisClient } from '../config/redis.js';
import { NotificationHistoryModel } from '../models/notification-history.model.js';
import { NotificationModel } from '../models/notification.model.js';
import { UserModel } from '../models/user.model.js';

const DIGEST_KEY_PREFIX = 'digest:pending:';
const logger = createLogger('scheduler');

async function scanDigestKeys(): Promise<string[]> {
  const keys: string[] = [];
  let cursor = '0';

  do {
    const [nextCursor, batch] = await redisClient.scan(
      cursor,
      'MATCH',
      `${DIGEST_KEY_PREFIX}*`,
      'COUNT',
      100,
    );
    cursor = nextCursor;
    keys.push(...batch);
  } while (cursor !== '0');

  return keys;
}

// Atomically read and clear a user's pending digest list so concurrent pushes are not lost
async function drainDigestList(key: string): Promise<DigestPendingItem[]> {
  const results = await redisClient.multi().lrange(key, 0, -1).del(key).exec();
  const rawItems = (results?.[0]?.[1] as string[] | undefined) ?? [];

  const parsed: DigestPendingItem[] = [];
  for (const raw of rawItems) {
    try {
      const item = JSON.parse(raw) as DigestPendingItem;
      if (item && item.eventId && item.title) {
        parsed.push(item);
      }
    } catch {
      logger.warn('Skipping malformed digest item', { key });
    }
  }
  return parsed;
}

export function buildDigestSummary(
  userName: string,
  items: DigestPendingItem[],
): { title: string; body: string } {
  const groupedCounts = new Map<string, number>();
  for (const item of items) {
    const label = `${item.category}:${item.eventType}`;
    groupedCounts.set(label, (groupedCounts.get(label) ?? 0) + 1);
  }

  const groupSummary = Array.from(groupedCounts.entries())
    .map(([group, count]) => `- ${group}: ${count}`)
    .join('\n');

  const itemLines = items
    .map((item, idx) => `${idx + 1}. ${item.title} — ${item.body}`)
    .join('\n');

  const count = items.length;
  const title = `Your DNS Digest (${count} ${count === 1 ? 'update' : 'updates'})`;
  const body = `Hi ${userName},\n\nYou have ${count} buffered low-priority updates:\n\nSummary by category:\n${groupSummary}\n\nDetails:\n${itemLines}`;

  return { title, body };
}

export async function flushPendingDigests(): Promise<number> {
  if (redisClient.status !== 'ready') {
    return 0;
  }

  const keys = await scanDigestKeys();
  if (keys.length === 0) {
    return 0;
  }

  let flushedCount = 0;

  for (const key of keys) {
    const userId = key.slice(DIGEST_KEY_PREFIX.length);
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      await redisClient.del(key);
      continue;
    }

    const items = await drainDigestList(key);
    if (items.length === 0) {
      continue;
    }

    const user = await UserModel.findById(userId).lean();
    if (!user || !user.email) {
      logger.warn('Skipping digest for missing user or email', { userId });
      continue;
    }

    const eventId = crypto.randomUUID();
    const { title, body } = buildDigestSummary(user.name, items);

    const notification = await NotificationModel.create({
      eventId,
      userId: user._id,
      eventType: EVENT_TYPES.DIGEST_READY,
      category: NOTIFICATION_CATEGORIES.PROMOTIONAL,
      channel: NOTIFICATION_CHANNELS.EMAIL,
      priority: NOTIFICATION_PRIORITIES.LOW,
      status: NOTIFICATION_STATUSES.PENDING,
      title,
      body,
    });

    await NotificationHistoryModel.create({
      notificationId: notification._id,
      eventId,
      channel: NOTIFICATION_CHANNELS.EMAIL,
      status: NOTIFICATION_STATUSES.PENDING,
      attempt: 0,
    });

    const job: ChannelJob = {
      notificationId: String(notification._id),
      eventId,
      userId,
      category: NOTIFICATION_CATEGORIES.PROMOTIONAL,
      channel: NOTIFICATION_CHANNELS.EMAIL,
      priority: NOTIFICATION_PRIORITIES.LOW,
      recipient: user.email,
      title,
      body,
      retryCount: 0,
    };

    await publishDigestJob(userId, job);
    flushedCount += 1;

    logger.info('Flushed digest email job', {
      userId,
      itemCount: items.length,
      notificationId: String(notification._id),
      eventId,
    });
  }

  return flushedCount;
}
