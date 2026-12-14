import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

const EVENT_TYPES = [
  'USER_REGISTERED',
  'ORDER_PLACED',
  'PAYMENT_SUCCESSFUL',
  'PASSWORD_RESET',
];

export const options = {
  stages: [
    { duration: '15s', target: 25 },
    { duration: '30s', target: 50 },
    { duration: '30s', target: 100 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<1000'],
  },
};

export function setup() {
  if (__ENV.USER_ID) {
    return { userId: __ENV.USER_ID };
  }

  const res = http.post(
    `${BASE_URL}/api/users`,
    JSON.stringify({
      name: 'k6 Stress User',
      email: `k6-stress-${Date.now()}@dns.local`,
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  const createdId = res.json('data.user._id');
  return { userId: createdId || '6b17da32d8d7ff59d60b00b5' };
}

export default function (data) {
  const eventType = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)];

  const payload = JSON.stringify({
    type: eventType,
    payload: {
      userId: data.userId,
      source: 'k6-stress-test',
    },
  });

  const res = http.post(`${BASE_URL}/api/events`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });

  check(res, {
    'status is 202': (r) => r.status === 202,
  });

  sleep(0.1);
}

export function teardown() {
  const lagRes = http.get(`${BASE_URL}/api/notifications/lag`);
  console.log('Kafka Consumer Lag:', lagRes.body);
}
