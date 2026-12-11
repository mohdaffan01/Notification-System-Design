import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const USER_ID = __ENV.USER_ID || '6b17da32d8d7ff59d60b00b5';

export const options = {
  scenarios: {
    low_medium_flood: {
      executor: 'constant-vus',
      vus: 15,
      duration: '20s',
      exec: 'sendNormalTraffic',
    },
    high_priority_spike: {
      executor: 'per-vu-iterations',
      vus: 2,
      iterations: 5,
      startTime: '5s',
      exec: 'sendHighPriority',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

export function sendNormalTraffic() {
  const type = Math.random() < 0.5 ? 'PROMOTIONAL_OFFER' : 'ORDER_PLACED';
  const payload = JSON.stringify({
    type,
    payload: {
      userId: USER_ID,
      source: 'k6-priority-flood',
    },
  });

  const res = http.post(`${BASE_URL}/api/events`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });

  check(res, {
    'normal event 202': (r) => r.status === 202,
  });

  sleep(0.1);
}

export function sendHighPriority() {
  const payload = JSON.stringify({
    type: 'PASSWORD_RESET',
    payload: {
      userId: USER_ID,
      source: 'k6-high-spike',
    },
  });

  const res = http.post(`${BASE_URL}/api/events`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });

  check(res, {
    'high priority 202': (r) => r.status === 202,
  });

  sleep(0.5);
}

export function teardown() {
  const statsRes = http.get(`${BASE_URL}/api/notifications/stats`);
  console.log('Final Delivery Stats:', statsRes.body);
}