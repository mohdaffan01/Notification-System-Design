import { afterEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PRIORITIES,
  type ChannelJob,
} from '@notification-system/shared';
import { parseChannelJob } from '../src/common/job.schema.js';
import { sendEmail } from '../src/email/email.provider.js';
import { sendSms } from '../src/sms/sms.provider.js';
import { deliverInApp } from '../src/inapp/inapp.provider.js';
import { NotificationModel } from '../src/models/notification.model.js';

function makeSampleJob(overrides: Partial<ChannelJob> = {}): ChannelJob {
  return {
    notificationId: '675a1234abcd5678ef901234',
    eventId: 'evt_test_001',
    userId: '675a0000abcd1111ef222233',
    category: NOTIFICATION_CATEGORIES.TRANSACTIONAL,
    channel: NOTIFICATION_CHANNELS.EMAIL,
    priority: NOTIFICATION_PRIORITIES.HIGH,
    recipient: 'user@example.com',
    title: 'Welcome to DNS',
    body: 'Your account is ready.',
    retryCount: 0,
    ...overrides,
  };
}

afterEach(() => {
  mock.restoreAll();
});

describe('Worker Job Schema & Channel Providers', () => {
  describe('parseChannelJob()', () => {
    it('parses a valid JSON ChannelJob payload', () => {
      const expected = makeSampleJob();
      const parsed = parseChannelJob(JSON.stringify(expected));
      assert.deepEqual(parsed, expected);
    });

    it('throws on invalid JSON string', () => {
      assert.throws(() => parseChannelJob('{bad-json'));
    });

    it('rejects unsupported channel or negative retryCount', () => {
      const invalidChannel = JSON.stringify({
        ...makeSampleJob(),
        channel: 'WHATSAPP',
      });
      assert.throws(() => parseChannelJob(invalidChannel));

      const negativeRetry = JSON.stringify(makeSampleJob({ retryCount: -1 }));
      assert.throws(() => parseChannelJob(negativeRetry));
    });
  });

  describe('Channel Delivery Providers', () => {
    it('sendEmail() returns nodemailer mock metadata in mock mode', async () => {
      const res = await sendEmail(makeSampleJob());
      assert.equal(res.provider, 'nodemailer');
      assert.equal(res.mode, 'mock');
      assert.ok(res.messageId && res.messageId.length > 0);
    });

    it('sendSms() returns simulated-sms delivery metadata', async () => {
      const res = await sendSms(
        makeSampleJob({
          channel: NOTIFICATION_CHANNELS.SMS,
          recipient: '+919876543210',
        }),
      );
      assert.equal(res.provider, 'simulated-sms');
      assert.equal(res.mode, 'mock');
      assert.ok(res.messageId?.startsWith('sms_'));
    });

    it('deliverInApp() marks notification isRead=false and throws if missing', async () => {
      const findAndUpdateMock = mock.method(
        NotificationModel,
        'findByIdAndUpdate',
        async () => ({ _id: '675a1234abcd5678ef901234', isRead: false }),
      );

      const res = await deliverInApp(
        makeSampleJob({ channel: NOTIFICATION_CHANNELS.IN_APP }),
      );
      assert.equal(res.provider, 'mongodb-inapp');
      assert.equal(res.mode, 'database');
      assert.equal(res.messageId, '675a1234abcd5678ef901234');
      assert.equal(findAndUpdateMock.mock.callCount(), 1);

      mock.restoreAll();
      mock.method(NotificationModel, 'findByIdAndUpdate', async () => null);
      await assert.rejects(
        () =>
          deliverInApp(makeSampleJob({ channel: NOTIFICATION_CHANNELS.IN_APP })),
        /Notification record not found/,
      );
    });
  });
});
