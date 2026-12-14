import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVENT_TYPES,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CHANNELS,
  type UserNotificationPreference,
} from '@notification-system/shared';
import { incomingEventSchema } from '../src/routing/event.schema.js';
import { evaluateSmartChannels } from '../src/services/preference.service.js';

const basePrefs: Omit<UserNotificationPreference, 'userId'> = {
  emailEnabled: true,
  smsEnabled: true,
  inAppEnabled: true,
  digestEnabled: false,
  isMuted: false,
  categories: {
    TRANSACTIONAL: true,
    PROMOTIONAL: true,
  },
  preferredTime: {
    enabled: false,
    startTime: '09:00',
    endTime: '21:00',
    timezone: 'UTC',
  },
};

describe('Notification Service Routing & Preferences', () => {
  describe('incomingEventSchema', () => {
    it('accepts valid notification events and rejects unknown types', () => {
      const valid = incomingEventSchema.parse({
        eventId: 'evt_1',
        type: EVENT_TYPES.ORDER_PLACED,
        timestamp: new Date().toISOString(),
        payload: { userId: '675a0000abcd1111ef222233', orderId: 'ord_9' },
      });
      assert.equal(valid.type, EVENT_TYPES.ORDER_PLACED);

      assert.throws(() =>
        incomingEventSchema.parse({
          eventId: 'evt_2',
          type: 'INVALID_EVENT',
          timestamp: new Date().toISOString(),
          payload: { userId: '675a0000abcd1111ef222233' },
        }),
      );
    });
  });

  describe('evaluateSmartChannels()', () => {
    it('routes online users to IN_APP for non-critical events', () => {
      const decision = evaluateSmartChannels({
        eventType: EVENT_TYPES.ORDER_PLACED,
        category: NOTIFICATION_CATEGORIES.TRANSACTIONAL,
        candidateChannels: [
          NOTIFICATION_CHANNELS.EMAIL,
          NOTIFICATION_CHANNELS.SMS,
          NOTIFICATION_CHANNELS.IN_APP,
        ],
        preferences: basePrefs,
        isOnline: true,
      });

      assert.deepEqual(decision.channels, [NOTIFICATION_CHANNELS.IN_APP]);
    });

    it('routes offline users to external channels (EMAIL, SMS) when enabled', () => {
      const decision = evaluateSmartChannels({
        eventType: EVENT_TYPES.ORDER_PLACED,
        category: NOTIFICATION_CATEGORIES.TRANSACTIONAL,
        candidateChannels: [
          NOTIFICATION_CHANNELS.EMAIL,
          NOTIFICATION_CHANNELS.SMS,
          NOTIFICATION_CHANNELS.IN_APP,
        ],
        preferences: basePrefs,
        isOnline: false,
      });

      assert.deepEqual(decision.channels, [
        NOTIFICATION_CHANNELS.EMAIL,
        NOTIFICATION_CHANNELS.SMS,
      ]);
    });

    it('skips muted non-critical events but allows PASSWORD_RESET', () => {
      const mutedPrefs = { ...basePrefs, isMuted: true };

      const skipped = evaluateSmartChannels({
        eventType: EVENT_TYPES.PROMOTIONAL_OFFER,
        category: NOTIFICATION_CATEGORIES.PROMOTIONAL,
        candidateChannels: [NOTIFICATION_CHANNELS.EMAIL],
        preferences: mutedPrefs,
        isOnline: false,
      });
      assert.deepEqual(skipped.channels, []);
      assert.ok(skipped.skipReason?.includes('muted'));

      const critical = evaluateSmartChannels({
        eventType: EVENT_TYPES.PASSWORD_RESET,
        category: NOTIFICATION_CATEGORIES.TRANSACTIONAL,
        candidateChannels: [NOTIFICATION_CHANNELS.EMAIL],
        preferences: mutedPrefs,
        isOnline: true,
      });
      assert.deepEqual(critical.channels, [NOTIFICATION_CHANNELS.EMAIL]);
    });
  });
});
