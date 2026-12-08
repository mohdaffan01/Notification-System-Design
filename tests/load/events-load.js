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
    { duration: '15s', target: 10 },
    { duration: '30s', target: 20 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

export default function () {
  const eventType = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)];
  const userId = `user-${__VU}-${__ITER}`;

  const payload = JSON.stringify({
    type: eventType,
    payload: {
      userId,
      source: 'k6-load-test',
    },
  });

  const res = http.post(`${BASE_URL}/api/events`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });

  check(res, {
    'status is 202': (r) => r.status === 202,
    'event published': (r) => {
      const data = r.json();
      return data && data.success === true && data.event && data.event.type === eventType;
    },
  });

  sleep(0.2);
}
