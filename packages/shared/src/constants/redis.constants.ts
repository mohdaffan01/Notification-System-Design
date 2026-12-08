export const REDIS_TTL = { //time to live in seconds
  ONLINE_STATUS_SECONDS: 300,
} as const;

export const REDIS_KEYS = {
  userOnline: (userId: string): string => `user:online:${userId}`,
} as const;