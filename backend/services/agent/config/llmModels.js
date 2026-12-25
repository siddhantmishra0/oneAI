import dotenv from "dotenv"
import { ChatGroq } from "@langchain/groq"
import { ChatGoogleGenerativeAI } from "@langchain/google-genai"
import { ChatOpenRouter } from "@langchain/openrouter";
dotenv.config({
    path: new URL("../.env", import.meta.url)
});

const groq = new ChatGroq({
    model: process.env.CHAT_MODEL || "openai/gpt-oss-120b",
    temperature: 0,
    maxTokens: undefined,
    maxRetries: 2,
})

const routerGroq = new ChatGroq({
    model: process.env.ROUTER_MODEL || process.env.CHAT_MODEL || "openai/gpt-oss-120b",
    temperature: 0,
    maxTokens: undefined,
    maxRetries: 2,
})

const gemini = new ChatGoogleGenerativeAI({
    model: process.env.VISION_MODEL || "gemini-3.6-flash",
    temperature: 0,
    maxRetries: 2,
})

const openrouter = new ChatOpenRouter({
    model: process.env.CODING_MODEL || "deepseek/deepseek-chat",
    temperature: 0,
    maxTokens: 2500
})

export const getModel = async (agent) => {
    switch (agent) {
        case "router":
        case "intent":
            return routerGroq

        case "chat":
        case "search":
            return groq

        case "coding":
            return openrouter

        case "imageAnalyzer":
            return gemini

        default:
            return groq
    }
}
