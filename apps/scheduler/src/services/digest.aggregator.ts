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

// Find all pending digest keys in Redis in small batches (non-blocking)
async function scanDigestKeys(): Promise<string[]> {
  const keys: string[] = [];
  // Start scanning from cursor '0' (the beginning of Redis keyspace)
  let cursor = '0';

  do {
    // Scan ~100 slots at a time matching "digest:pending:*"
    const [nextCursor, batch] = await redisClient.scan(
      cursor,
      'MATCH',
      `${DIGEST_KEY_PREFIX}*`,
      'COUNT',
      100,
    );
    cursor = nextCursor; // Move bookmark to the next batch position
    keys.push(...batch);
  } while (cursor !== '0'); // Stop when Redis returns '0' (full scan complete)

  return keys;
}

// Atomically read and clear a user's pending digest list so concurrent pushes are not lost
async function drainDigestList(key: string): Promise<DigestPendingItem[]> {
  const results = await redisClient.multi().lrange(key, 0, -1).del(key).exec();
  const rawItems = (results?.[0]?.[1] as string[] | undefined) ?? [];

  // Parse each JSON string into a valid digest item and skip broken entries
  const parsed: DigestPendingItem[] = [];
  for (const raw of rawItems) {
    try {
      const item = JSON.parse(raw) as DigestPendingItem;
      // Keep only items that have the required fields
      if (item && item.eventId && item.title) {
        parsed.push(item);
      }
    } catch {
      logger.warn('Skipping malformed digest item', { key });
    }
  }
  return parsed;
}

// Combine all buffered items for a user into a single digest email title and body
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

// Main scheduler job: collect buffered items per user and send one digest email job to Kafka
export async function flushPendingDigests(): Promise<number> {
  // Skip this cycle if Redis is not connected yet
  if (redisClient.status !== 'ready') {
    return 0;
  }

  // Find all user digest keys currently stored in Redis
  const keys = await scanDigestKeys();
  if (keys.length === 0) {
    return 0;
  }

  let flushedCount = 0;

  for (const key of keys) {
    // Extract userId from "digest:pending:<userId>" and drop invalid keys
    const userId = key.slice(DIGEST_KEY_PREFIX.length);
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      await redisClient.del(key);
      continue;
    }

    // Read and clear the user's buffered notifications atomically
    const items = await drainDigestList(key);
    if (items.length === 0) {
      continue;
    }

    // Fetch recipient email from MongoDB
    const user = await UserModel.findById(userId).lean();
    if (!user || !user.email) {
      logger.warn('Skipping digest for missing user or email', { userId });
      continue;
    }

    // Build a single summary title and body from all buffered items
    const eventId = crypto.randomUUID();
    const { title, body } = buildDigestSummary(user.name, items);

    // Save the digest notification and initial history record as PENDING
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

    // Build the email worker job payload and publish it to Kafka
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
