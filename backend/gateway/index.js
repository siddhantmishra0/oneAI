import express from "express";
import dotenv from "dotenv";
import proxy from "express-http-proxy";
import { Readable } from "stream";
dotenv.config();
import cors from "cors";
import cookieParser from "cookie-parser";
import protect from "./middleware/auth.middleware.js";
import getCurrentUser from "./controllers/user.controller.js";
import { proxyWithHeader } from "./utils/proxyWithHeader.js";
import morgan from "morgan";

const PORT = process.env.PORT;
const app = express();

app.use(cors({
    origin: process.env.FRONTEND_URL,
    credentials: true
}))

app.use(cookieParser())
app.use(morgan("dev"))

// Block internal-only microservice endpoints from external clients
const INTERNAL_AUTH_PATHS = new Set(["/update-plan", "/deduct-credits", "/refund-credits"]);
const INTERNAL_CHAT_PATHS = new Set(["/save-message"]);
const INTERNAL_AGENT_PREFIX = "/internal/";

app.use("/api/auth", (req, res, next) => {
    if (INTERNAL_AUTH_PATHS.has(req.path)) {
        return res.status(403).json({ message: "Forbidden" });
    }
    next();
}, proxy(process.env.AUTH_SERVICE))

app.use("/api/chat", protect, (req, res, next) => {
    if (INTERNAL_CHAT_PATHS.has(req.path)) {
        return res.status(403).json({ message: "Forbidden" });
    }
    next();
}, proxyWithHeader(process.env.CHAT_SERVICE))

// Non-buffering streaming proxy for SSE responses from the agent service
app.post("/api/agent/stream", protect, async (req, res) => {
    try {
        const upstreamUrl = `${process.env.AGENT_SERVICE}/stream`;
        const headers = {
            "x-user-id": String(req.user.userID)
        };
        if (req.headers["content-type"]) {
            headers["content-type"] = req.headers["content-type"];
        }
        if (req.headers["content-length"]) {
            headers["content-length"] = req.headers["content-length"];
        }

        const upstream = await fetch(upstreamUrl, {
            method: "POST",
            headers,
            body: Readable.toWeb(req),
            duplex: "half"
        });

        res.status(upstream.status);
        const contentType = upstream.headers.get("content-type") || "text/event-stream";
        res.setHeader("Content-Type", contentType);
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("X-Accel-Buffering", "no");
        res.flushHeaders?.();

        if (!upstream.body) {
            return res.end();
        }

        const reader = upstream.body.getReader();
        // Listen on res (not req): req 'close' fires once the POST body finishes sending.
        res.on("close", () => {
            if (!res.writableEnded) {
                reader.cancel().catch(() => {});
            }
        });

        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) res.write(Buffer.from(value));
        }
        res.end();
    } catch (error) {
        if (!res.headersSent) {
            res.status(502).json({ message: `Agent stream proxy error: ${error.message}` });
        } else {
            res.write(`event: error\ndata: ${JSON.stringify({ message: error.message })}\n\n`);
            res.end();
        }
    }
});

app.use("/api/agent", protect, (req, res, next) => {
    if (req.path.startsWith(INTERNAL_AGENT_PREFIX)) {
        return res.status(403).json({ message: "Forbidden" });
    }
    next();
}, proxyWithHeader(process.env.AGENT_SERVICE))
app.use("/api/billing", protect, proxyWithHeader(process.env.BILLING_SERVICE))
app.get("/api/me", protect, getCurrentUser)
app.get("/", (req, res) => {
    res.json({ message: "Gateway server is running" });
})

app.listen(PORT, () => {
    console.log(`Gateway server is running on port ${PORT}`)
})
