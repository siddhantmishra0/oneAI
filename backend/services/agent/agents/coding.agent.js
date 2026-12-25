import { getModel } from "../config/llmModels.js"
import { refundCredits, reserveCredits } from "../utils/deductCredits.js"
import { checkAgentLimit } from "../config/agentLimit.js"
import { extractJson } from "../utils/extractJson.js"

const getChunkText = (chunk) => {
    if (typeof chunk?.content === "string") return chunk.content
    if (Array.isArray(chunk?.content)) {
        return chunk.content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("")
    }
    return ""
}

export const codingAgent = async (state) => {
    let reserved = false
    let credits = state.credits
    try {
        await checkAgentLimit(state.userId, "coding")
        const creditRes = await reserveCredits(state.userId, "coding")
        reserved = true
        credits = creditRes?.credits

        state.emit?.("step", { stage: "intent", label: "Analyzing coding request..." })
        const intentLlm = await getModel("intent")
        const llm = await getModel("coding")

        const intentRes = await intentLlm.invoke(`You are an intent classifier.
Return ONLY one of these values:
CODE_GENERATION
CODE_REVIEW
CODE_EXPLANATION
DEBUGGING
OPTIMIZATION
CONVERSION
DOCUMENTATION

User Request:
${state.prompt}`)

        const intent = String(intentRes.content || "").trim().toUpperCase()

        if (intent === "CODE_GENERATION") {
            state.emit?.("step", { stage: "generating", label: "Building project files..." })
            const prompt = `You are oneAI Coding Agent.
Generate the requested project.

Default stack:
- HTML
- CSS
- JavaScript

Use React / Next.js / Vue ONLY if explicitly requested.

Rules:
- Responsive, modern UI, CSS variables, Flexbox/Grid, smooth hover effects, clean spacing
- Single page unless user asks otherwise
- Return ONLY valid JSON (no markdown fences, no extra text)

Schema:
{
  "files": [
    { "name": "index.html", "content": "..." },
    { "name": "style.css", "content": "..." },
    { "name": "script.js", "content": "..." }
  ]
}

User request: ${state.prompt}`

            const res = await llm.invoke(prompt)
            const data = extractJson(res.content)
            return {
                ...state,
                aiResponse: "Code generated successfully. Open the Artifact panel to edit, preview, or download it as a ZIP.",
                artifacts: [
                    {
                        id: Date.now(),
                        type: "Project",
                        files: data.files || [],
                        title: state.prompt.slice(0, 60)
                    }
                ],
                credits
            }
        }

        state.emit?.("step", { stage: "generating", label: `Running ${intent.toLowerCase().replace("_", " ")}...` })
        const promptText = `The user's request is: ${intent}
Return Markdown only. Never generate project file JSON.
Use clean headings (# Overview, ## Explanation, ## Problems, ## Improvements, ## Best Practices, ## Optimized Code).

User Request:
${state.prompt}`

        let fullText = ""
        if (state.emit) {
            const stream = await llm.stream(promptText)
            for await (const chunk of stream) {
                const delta = getChunkText(chunk)
                if (delta) {
                    fullText += delta
                    state.emit("token", { text: delta })
                }
            }
        } else {
            const res = await llm.invoke(promptText)
            fullText = getChunkText(res)
        }

        return {
            ...state,
            aiResponse: fullText,
            artifacts: [],
            credits
        }
    } catch (error) {
        if (reserved) await refundCredits(state.userId, "coding")
        console.log(error)
        return {
            ...state,
            aiResponse: error?.data?.message || error?.message || "Failed to generate code"
        }
    }
}
