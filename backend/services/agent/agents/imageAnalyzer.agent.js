import { HumanMessage, SystemMessage } from "@langchain/core/messages"
import { getModel } from "../config/llmModels.js"
import fs from "fs/promises"
import { existsSync } from "fs"
import { refundCredits, reserveCredits } from "../utils/deductCredits.js"
import { checkAgentLimit } from "../config/agentLimit.js"

const getChunkText = (chunk) => {
    if (typeof chunk?.content === "string") return chunk.content
    if (Array.isArray(chunk?.content)) {
        return chunk.content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("")
    }
    return ""
}

export const imageAnalyzer = async (state) => {
    let reserved = false
    let credits = state.credits
    try {
        await checkAgentLimit(state.userId, "image")
        const creditRes = await reserveCredits(state.userId, "imageAnalyzer")
        reserved = true
        credits = creditRes?.credits

        state.emit?.("step", { stage: "analyzing", label: "Analyzing uploaded image..." })
        const llm = await getModel("imageAnalyzer")
        const imageBuffer = await fs.readFile(state.file.path)
        const base64Image = imageBuffer.toString("base64")
        const messages = [
            new SystemMessage(`You are oneAI Image Agent.
Rules:
- Analyze only the uploaded image.
- Answer the user's question accurately.
- If text exists in the image, extract it.
- If charts or tables exist, explain them.
- If something is unclear, say so.
- Use Markdown when helpful. Do not hallucinate.`),
            new HumanMessage({
                content: [
                    { type: "text", text: state.prompt || "Analyze the image" },
                    {
                        type: "image_url",
                        image_url: { url: `data:${state.file.mimetype};base64,${base64Image}` }
                    }
                ]
            })
        ]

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
        if (reserved) await refundCredits(state.userId, "imageAnalyzer")
        console.log(error)
        return {
            ...state,
            aiResponse: error?.data?.message || error?.message || "Failed to analyze image"
        }
    } finally {
        if (state.file?.path && existsSync(state.file.path)) {
            await fs.unlink(state.file.path).catch(() => {})
        }
    }
}
