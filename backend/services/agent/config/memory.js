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
    const key = `messages-${conversationId}`
    const rawMessages = await redis.get(key)
    const messages = rawMessages ? JSON.parse(rawMessages) : []
    messages.push({ role, content })
    while (messages.length > MAX_MESSAGES) {
        messages.shift()
    }
    await redis.set(key, JSON.stringify(messages), "EX", MEMORY_TTL_SECONDS)
}
