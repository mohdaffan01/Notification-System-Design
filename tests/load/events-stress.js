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

export default function () {
  const eventType = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)];

  const payload = JSON.stringify({
    type: eventType,
    payload: {
      userId: `stress-user-${__VU}-${__ITER}`,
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
