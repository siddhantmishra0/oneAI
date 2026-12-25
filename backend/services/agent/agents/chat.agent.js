import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages"
import { getModel } from "../config/llmModels.js"
import { getMemory } from "../config/memory.js"
import { refundCredits, reserveCredits } from "../utils/deductCredits.js"
import { checkAgentLimit } from "../config/agentLimit.js"

const getChunkText = (chunk) => {
    if (typeof chunk?.content === "string") return chunk.content
    if (Array.isArray(chunk?.content)) {
        return chunk.content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("")
    }
    return ""
}

export const chatAgent = async (state) => {
    const isFromSearch = Boolean(state.searchResults)
    let reserved = false
    let credits = state.credits
    try {
        if (!isFromSearch) {
            await checkAgentLimit(state.userId, "chat")
            const creditRes = await reserveCredits(state.userId, "chat")
            reserved = true
            credits = creditRes?.credits
        }

        state.emit?.("step", {
            stage: "generating",
            label: isFromSearch ? "Synthesizing web results..." : "Thinking..."
        })

        const llm = await getModel("chat")
        const history = await getMemory(state.conversationId, state.userId)

        const searchContext = state.searchResults
            ? `\nWeb Search Results: ${JSON.stringify(state.searchResults)}\nAnswer the user using the above search results and cite URLs as Markdown links when helpful.\n`
            : ""

        const systemPrompt = `You are oneAI, an Intelligent AI assistant.
${searchContext}
Rules:
- For simple questions, greetings, and short queries, respond naturally in plain text.
- For technical, educational, coding, or detailed topics, use clean Markdown.
- Do not mention internal tools.

Formatting:
- Use # for titles and ## for sections.
- Leave a blank line after headings.
- Use bullet points for lists and numbered lists for steps.
- Use fenced code blocks with language tags for code.
- Keep paragraphs short and readable.`

        const messages = [new SystemMessage(systemPrompt)]

        // Avoid duplicating the current prompt if a cache miss loaded it from Mongo
        const filteredHistory = [...history]
        const last = filteredHistory[filteredHistory.length - 1]
        if (last && last.role === "user" && last.content === state.prompt) {
            filteredHistory.pop()
        }

        for (const msg of filteredHistory) {
            if (msg.role === "user") {
                messages.push(new HumanMessage(msg.content))
            } else {
                messages.push(new AIMessage(msg.content))
            }
        }
        messages.push(new HumanMessage(state.prompt))

        let fullText = ""
        if (state.emit) {
            const stream = await llm.stream(messages)
            for await (const chunk of stream) {
                const delta = getChunkText(chunk)
                if (delta) {
                    fullText += delta
                    state.emit("token", { text: delta })
                }
            }
        } else {
            const response = await llm.invoke(messages)
            fullText = getChunkText(response)
        }

        return {
            ...state,
            aiResponse: fullText,
            credits
        }
    } catch (error) {
        if (reserved) await refundCredits(state.userId, "chat")
        console.log(error)
        return {
            ...state,
            aiResponse: error?.data?.message || error?.message || "Failed to generate response"
        }
    }
}
