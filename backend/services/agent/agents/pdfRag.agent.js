import fs from "fs"
import axios from "axios"
import { PDFParse } from "pdf-parse"
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters"
import { getVectorStore, vectorStore } from "../config/vectorDb.js"
import { getModel } from "../config/llmModels.js"
import { HumanMessage, SystemMessage } from "@langchain/core/messages"
import { refundCredits, reserveCredits } from "../utils/deductCredits.js"
import { checkAgentLimit } from "../config/agentLimit.js"

const getChunkText = (chunk) => {
    if (typeof chunk?.content === "string") return chunk.content
    if (Array.isArray(chunk?.content)) {
        return chunk.content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("")
    }
    return ""
}

export const pdfRag = async (state) => {
    let reserved = false
    let credits = state.credits
    let activePdfContext = state.pdfContext

    try {
        await checkAgentLimit(state.userId, "pdf")
        const creditRes = await reserveCredits(state.userId, "pdfRag")
        reserved = true
        credits = creditRes?.credits

        let store
        if (state.file?.path) {
            state.emit?.("step", { stage: "parsing", label: `Reading ${state.file.originalname}...` })
            const buffer = fs.readFileSync(state.file.path)
            const pdf = new PDFParse({ data: buffer })
            const result = await pdf.getText()

            const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 1000, chunkOverlap: 200 })
            const docs = []

            if (Array.isArray(result.pages) && result.pages.length > 0) {
                for (const page of result.pages) {
                    const pageText = (page.text || "").trim()
                    if (!pageText) continue
                    const pageDocs = await splitter.createDocuments(
                        [pageText],
                        [{ page: page.num, fileName: state.file.originalname }]
                    )
                    docs.push(...pageDocs)
                }
            } else {
                const fallbackDocs = await splitter.createDocuments(
                    [result.text || ""],
                    [{ page: 1, fileName: state.file.originalname }]
                )
                docs.push(...fallbackDocs)
            }

            if (docs.length === 0) {
                throw new Error("Could not extract readable text from this PDF.")
            }

            state.emit?.("step", {
                stage: "embedding",
                label: `Indexing ${docs.length} chunks into Pinecone...`
            })
            const namespace = `pdf-${state.conversationId}-${Date.now()}`
            store = await vectorStore(docs, namespace)

            activePdfContext = {
                namespace,
                fileName: state.file.originalname,
                uploadedAt: new Date().toISOString()
            }

            // Persist namespace on conversation so follow-up questions skip re-upload
            await axios.post(
                `${process.env.CHAT_SERVICE}/update-conversation`,
                { id: state.conversationId, pdfContext: activePdfContext },
                { headers: { "x-user-id": String(state.userId) } }
            ).catch((err) => {
                console.log("Failed to persist pdfContext:", err?.response?.data || err.message)
            })
        } else if (state.pdfContext?.namespace) {
            state.emit?.("step", {
                stage: "retrieving",
                label: `Searching ${state.pdfContext.fileName || "uploaded PDF"}...`
            })
            store = await getVectorStore(state.pdfContext.namespace)
        } else {
            throw new Error("Please attach a PDF file first.")
        }

        state.emit?.("step", { stage: "retrieving", label: "Finding most relevant sections..." })
        const relevantDocs = await store.similaritySearch(state.prompt, 5)

        const citations = relevantDocs.map((d) => ({
            page: d.metadata?.page || 1,
            snippet: String(d.pageContent || "").replace(/\s+/g, " ").trim().slice(0, 180)
        }))

        const context = relevantDocs
            .map((d) => `[Page ${d.metadata?.page || 1}]\n${d.pageContent}`)
            .join("\n\n")

        state.emit?.("step", { stage: "generating", label: "Drafting grounded answer..." })
        const llm = await getModel("pdf-rag")
        const messages = [
            new SystemMessage(`You are oneAI PDF Assistant.

Rules:
- Answer ONLY from the provided PDF excerpts.
- Never make up information.
- Reference page numbers inline when helpful (e.g., "(p. 2)").
- If the answer is not present in the PDF, reply: "I couldn't find this information in the uploaded PDF."
- Use clean Markdown formatting.`),
            new HumanMessage(`Context:\n${context}\n\nQuestion: ${state.prompt}`)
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
            citations,
            pdfContext: activePdfContext,
            credits
        }
    } catch (error) {
        if (reserved) await refundCredits(state.userId, "pdfRag")
        console.log(error)
        return {
            ...state,
            aiResponse: error?.data?.message || error?.message || "Failed to analyze PDF"
        }
    } finally {
        if (state.file?.path && fs.existsSync(state.file.path)) {
            try {
                fs.unlinkSync(state.file.path)
            } catch (e) {
                console.log("Failed to remove temp PDF:", e.message)
            }
        }
    }
}
