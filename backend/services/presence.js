import { createClient } from "@redis/client";

const TTL_MS = 75_000;
const REFRESH_MS = 30_000;
const key = (userId) => `samar:presence:${userId}`;

/**
 * Who is connected. Each socket is an entry with an expiry time in Redis, refreshed while it lives,
 * so a crashed server cannot leave people online forever. Sockets of this process are also kept in
 * memory: when Redis is unreachable, presence still works for a single server.
 */
class Presence {
  local = new Map();
  client = null;
  timer = null;
  warned = false;

  async start() {
    if (process.env.REDIS_URI) {
      this.client = createClient({
        url: process.env.REDIS_URI,
        disableOfflineQueue: true,
        socket: { connectTimeout: 5000, reconnectStrategy: (retries) => Math.min(retries * 500, 15_000) },
      });
      this.client.on("ready", () => (this.warned = false));
      this.client.on("error", (error) => {
        if (this.warned) return;
        this.warned = true;
        console.warn(`Redis is unavailable, presence uses this server only (${error.code ?? error.message})`);
      });
      const connecting = this.client.connect().catch(() => {});
      await Promise.race([connecting, new Promise((resolve) => setTimeout(resolve, 1500))]);
    }
    this.timer = setInterval(() => this.refresh(), REFRESH_MS);
    this.timer.unref();
  }

  async stop() {
    clearInterval(this.timer);
    this.local.clear();
    this.client?.destroy();
    this.client = null;
  }

  get redisReady() {
    return Boolean(this.client?.isReady);
  }

  async redis(action, fallback) {
    if (!this.redisReady) return fallback;
    try {
      return await action(this.client);
    } catch {
      return fallback;
    }
  }

  async add(userId, socketId) {
    if (!this.local.has(userId)) this.local.set(userId, new Set());
    this.local.get(userId).add(socketId);
    await this.touch(userId, [socketId]);
  }

  async remove(userId, socketId) {
    const sockets = this.local.get(userId);
    sockets?.delete(socketId);
    if (!sockets?.size) this.local.delete(userId);
    await this.redis((redis) => redis.zRem(key(userId), socketId));
  }

  async touch(userId, socketIds) {
    const score = Date.now() + TTL_MS;
    await this.redis((redis) =>
      redis
        .multi()
        .zAdd(key(userId), socketIds.map((value) => ({ score, value })))
        .zRemRangeByScore(key(userId), "-inf", Date.now())
        .pExpire(key(userId), TTL_MS)
        .exec(),
    );
  }

  async refresh() {
    await Promise.all([...this.local].map(([userId, sockets]) => this.touch(userId, [...sockets])));
  }

  async isOnline(userId) {
    if (this.local.has(String(userId))) return true;
    return (await this.redis((redis) => redis.zCount(key(userId), Date.now(), "+inf"), 0)) > 0;
  }

  /** The subset of `userIds` that is online. */
  async online(userIds) {
    const flags = await Promise.all(userIds.map((id) => this.isOnline(id)));
    return new Set(userIds.filter((_, i) => flags[i]).map(String));
  }
}

export const presence = new Presence();
