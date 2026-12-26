import axios from "axios"
import { graph } from "../graph/graph.js"
import { addMessage } from "../config/memory.js"
import { getFromS3 } from "../utils/getFromS3.js"
import { deleteNamespace } from "../config/vectorDb.js"

const fetchConversationContext = async (conversationId, userId) => {
    try {
        const { data } = await axios.get(
            `${process.env.CHAT_SERVICE}/get-conversation/${conversationId}`,
            { headers: { "x-user-id": String(userId) } }
        )
        return data?.pdfContext || null
    } catch {
        return null
    }
}

export const agent = async (req, res, next) => {
    try {
        const { prompt, conversationId, agent: requestedAgent } = req.body
        const file = req.file
        const userId = req.headers["x-user-id"]
        const pdfContext = await fetchConversationContext(conversationId, userId)

        await axios.post(
            `${process.env.CHAT_SERVICE}/save-message`,
            { conversationId, role: "user", content: prompt },
            { headers: { "x-user-id": String(userId) } }
        )

        const result = await graph.invoke({
            prompt,
            conversationId,
            agent: requestedAgent,
            userId,
            file,
            pdfContext
        })

        await addMessage(conversationId, "user", prompt)
        await addMessage(conversationId, "assistant", result.aiResponse)

        await axios.post(
            `${process.env.CHAT_SERVICE}/save-message`,
            {
                conversationId,
                role: "assistant",
                content: result?.aiResponse,
                agent: result?.agent,
                images: result?.images,
                artifacts: result?.artifacts,
                citations: result?.citations
            },
            { headers: { "x-user-id": String(userId) } }
        )

        return res.status(200).json({
            answer: result?.aiResponse,
            agent: result?.agent,
            images: result?.images,
            artifacts: result?.artifacts,
            citations: result?.citations,
            pdfContext: result?.pdfContext,
            credits: result?.credits
        })
    } catch (error) {
        next(error)
    }
}

export const agentStream = async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8")
    res.setHeader("Cache-Control", "no-cache, no-transform")
    res.setHeader("Connection", "keep-alive")
    res.setHeader("X-Accel-Buffering", "no")
    res.flushHeaders?.()

    let closed = false
    // Listen on res (not req): in Node 18+/Express 5, req 'close' fires as soon
    // as the POST body finishes parsing, which would silently drop all SSE events.
    res.on("close", () => {
        if (!res.writableEnded) closed = true
    })

    const emit = (event, payload) => {
        if (closed || res.writableEnded) return
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`)
    }

    try {
        const { prompt, conversationId, agent: requestedAgent } = req.body
        const file = req.file
        const userId = req.headers["x-user-id"]

        if (!userId || !conversationId || !prompt) {
            emit("error", { message: "Missing required fields (prompt, conversationId)" })
            return res.end()
        }

        const pdfContext = await fetchConversationContext(conversationId, userId)

        await axios.post(
            `${process.env.CHAT_SERVICE}/save-message`,
            { conversationId, role: "user", content: prompt },
            { headers: { "x-user-id": String(userId) } }
        )

        const result = await graph.invoke({
            prompt,
            conversationId,
            agent: requestedAgent,
            userId,
            file,
            pdfContext,
            emit
        })

        await addMessage(conversationId, "user", prompt)
        await addMessage(conversationId, "assistant", result.aiResponse)

        await axios.post(
            `${process.env.CHAT_SERVICE}/save-message`,
            {
                conversationId,
                role: "assistant",
                content: result?.aiResponse,
                agent: result?.agent,
                images: result?.images,
                artifacts: result?.artifacts,
                citations: result?.citations
            },
            { headers: { "x-user-id": String(userId) } }
        )

        emit("done", {
            answer: result?.aiResponse || "",
            agent: result?.agent,
            images: result?.images || [],
            artifacts: result?.artifacts || [],
            citations: result?.citations || [],
            pdfContext: result?.pdfContext || null,
            credits: result?.credits
        })
        res.end()
    } catch (error) {
        console.log("agentStream error:", error)
        emit("error", { message: error?.data?.message || error?.message || "Stream failed" })
        res.end()
    }
}

export const getFile = async (req, res) => {
    try {
        const key = String(req.params.key || "")
        const userId = String(req.headers["x-user-id"] || "")
        if (!/^[a-zA-Z0-9._-]+$/.test(key)) {
            return res.status(400).json({ message: "Invalid file key" })
        }
        // Files created with user prefix "u-<userId>-..." are restricted to their owner
        if (key.startsWith("u-") && (!userId || !key.startsWith(`u-${userId}-`))) {
            return res.status(403).json({ message: "Forbidden" })
        }
        const signedUrl = await getFromS3(key, 60 * 60)
        return res.redirect(302, signedUrl)
    } catch (error) {
        return res.status(500).json({ message: `Failed to fetch file: ${error.message}` })
    }
}

export const cleanupNamespace = async (req, res) => {
    try {
        const { namespace } = req.body || {}
        if (!namespace || typeof namespace !== "string") {
            return res.status(400).json({ message: "namespace is required" })
        }
        await deleteNamespace(namespace)
        return res.status(200).json({ success: true })
    } catch (error) {
        return res.status(500).json({ message: `Failed to cleanup namespace: ${error.message}` })
    }
}
