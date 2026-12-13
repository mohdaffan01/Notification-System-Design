export const REDIS_TTL = { //time to live in seconds
  ONLINE_STATUS_SECONDS: 300,
  USER_RATE_LIMIT_SECONDS: 3600,
  CHANNEL_RATE_LIMIT_SECONDS: 2,
  // Pending digest items expire after 24 hours if not flushed
  DIGEST_PENDING_SECONDS: 86400,
} as const;

export const REDIS_KEYS = {
  userOnline: (userId: string): string => `user:online:${userId}`,
  userRateLimit: (userId: string, channel: string): string =>
    `ratelimit:${userId}:${channel}`,
  channelRateLimit: (channel: string, epochSecond: number): string =>
    `ratelimit:channel:${channel}:${epochSecond}`,
  // Per-user Redis list holding LOW priority alerts waiting for digest flush
  digestPending: (userId: string): string => `digest:pending:${userId}`,
} as const;