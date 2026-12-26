import redis from "../../../shared/redis/redis.js"
import { getMessages } from "../utils/getMessages.js"

const MEMORY_TTL_SECONDS = 24 * 60 * 60;
const MAX_MESSAGES = 20;

export const getMemory = async (conversationId, userId) => {
    const key = `messages-${conversationId}`
    const cached = await redis.get(key)
    if (cached) {
        return JSON.parse(cached)
    }
    const messages = await getMessages(conversationId, userId)
    const trimmed = Array.isArray(messages) ? messages.slice(-MAX_MESSAGES) : []
    await redis.set(key, JSON.stringify(trimmed), "EX", MEMORY_TTL_SECONDS)
    return trimmed
}

export const addMessage = async (conversationId, role, content) => {
    if (!content) return
    const key = `messages-${conversationId}`
    const rawMessages = await redis.get(key)
    const messages = rawMessages ? JSON.parse(rawMessages) : []

    // Avoid duplicating the user turn when getMemory() loaded it from MongoDB on a cache miss
    const last = messages[messages.length - 1]
    if (last && last.role === role && last.content === content) {
        await redis.expire(key, MEMORY_TTL_SECONDS)
        return
    }

    messages.push({ role, content })
    while (messages.length > MAX_MESSAGES) {
        messages.shift()
    }
    await redis.set(key, JSON.stringify(messages), "EX", MEMORY_TTL_SECONDS)
}
