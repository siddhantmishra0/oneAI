import { getModel } from "../config/llmModels.js"

const ALLOWED_AGENTS = new Set(["chat", "coding", "search", "pdf", "ppt", "image", "pdfRag", "imageAnalyzer"])

export const router = async (state) => {
    state.emit?.("step", { stage: "routing", label: "Selecting the best agent..." })

    if (state.file) {
        if (state.file.mimetype === "application/pdf") {
            state.emit?.("agent", { agent: "pdfRag" })
            return { ...state, agent: "pdfRag" }
        }
        if (state.file.mimetype.startsWith("image/")) {
            state.emit?.("agent", { agent: "imageAnalyzer" })
            return { ...state, agent: "imageAnalyzer" }
        }
    }

    if (state.agent && state.agent !== "auto") {
        // Explicit "pdf" with an active uploaded PDF routes to follow-up RAG Q&A
        if (state.agent === "pdf" && state.pdfContext?.namespace) {
            state.emit?.("agent", { agent: "pdfRag" })
            return { ...state, agent: "pdfRag" }
        }
        const selected = ALLOWED_AGENTS.has(state.agent) ? state.agent : "chat"
        state.emit?.("agent", { agent: selected })
        return { ...state, agent: selected }
    }

    const llm = await getModel("router")
    const hasPdf = Boolean(state.pdfContext?.namespace)
    const prompt = `You are an agent router.
Available agents:
- chat
- coding
- image
- pdf
- ppt
- search
${hasPdf ? "- pdfRag (use this when the user asks a follow-up question about the already-uploaded PDF: " + state.pdfContext.fileName + ")" : ""}

Rules:
- chat: general conversation, explanations, learning, questions.
- search: current events, latest information, news, recent developments, internet lookup.
- coding: generate code, debug code, build projects, architecture, API design.
- pdf: generate a new downloadable PDF document.
${hasPdf ? "- pdfRag: answer questions referencing the uploaded PDF." : ""}
- ppt: generate a downloadable PowerPoint presentation.
- image: generate or create an image.

RETURN ONLY ONE WORD from the allowed list.

User Query:
${state.prompt}`

    const response = await llm.invoke(prompt)
    const raw = String(response.content || "").trim().toLowerCase()
    const mapped = raw === "pdfrag" ? "pdfRag" : raw
    const chosen = ALLOWED_AGENTS.has(mapped) && (mapped !== "pdfRag" || hasPdf) ? mapped : "chat"

    state.emit?.("agent", { agent: chosen })
    return { ...state, agent: chosen }
}
