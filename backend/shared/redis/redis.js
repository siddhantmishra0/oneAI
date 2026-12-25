import Redis from "ioredis";

const redis = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: false,
    retryStrategy: (times) => Math.min(times * 200, 3000)
});

redis.on("connect", () => {
    console.log("redis connected!");
});

redis.on("error", (err) => {
    console.error("redis error:", err.message);
});

export default redis;
