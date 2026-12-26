import express from "express"
import { agent, agentStream, cleanupNamespace, getFile } from "../controllers/agent.controller.js"
import multer from "../config/multer.js"

const router = express.Router()

router.post("/chat", multer.single("file"), agent)
router.post("/stream", multer.single("file"), agentStream)
router.get("/file/:key", getFile)
router.post("/internal/cleanup-namespace", cleanupNamespace)

export default router
