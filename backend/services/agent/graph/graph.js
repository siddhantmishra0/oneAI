import { StateGraph } from "@langchain/langgraph";
import { agentState } from "./state.js";
import { router } from "./router.js";
import { chatAgent } from "../agents/chat.agent.js";
import { codingAgent } from "../agents/coding.agent.js";
import { imageAgent } from "../agents/image.agent.js";
import { pdfAgent } from "../agents/pdf.agent.js";
import { pptAgent } from "../agents/ppt.agent.js";
import { searchAgent } from "../agents/search.agent.js";
import { pdfRag } from "../agents/pdfRag.agent.js";
import { imageAnalyzer } from "../agents/imageAnalyzer.agent.js";

const workflow = new StateGraph(agentState)

workflow.addNode("router", router)
workflow.addNode("chat", chatAgent)
workflow.addNode("coding", codingAgent)
workflow.addNode("image", imageAgent)
workflow.addNode("pdf", pdfAgent)
workflow.addNode("ppt", pptAgent)
workflow.addNode("search", searchAgent)
workflow.addNode("pdfRag", pdfRag)
workflow.addNode("imageAnalyzer", imageAnalyzer)

workflow.addEdge("__start__", "router")
workflow.addConditionalEdges("router", (state) => {
    switch (state.agent) {
        case "coding":
            return "coding"
        case "image":
            return "image"
        case "pdf":
            return "pdf"
        case "ppt":
            return "ppt"
        case "search":
            return "search"
        case "pdfRag":
            return "pdfRag"
        case "imageAnalyzer":
            return "imageAnalyzer"
        default:
            return "chat"
    }
}, {
    chat: "chat",
    coding: "coding",
    image: "image",
    pdf: "pdf",
    ppt: "ppt",
    search: "search",
    pdfRag: "pdfRag",
    imageAnalyzer: "imageAnalyzer"
})

// Stop immediately if search fails (rate limit / insufficient credits)
workflow.addConditionalEdges("search", (state) => {
    return state.searchError ? "__end__" : "chat"
}, {
    chat: "chat",
    __end__: "__end__"
})

workflow.addEdge("chat", "__end__")
workflow.addEdge("coding", "__end__")
workflow.addEdge("pdf", "__end__")
workflow.addEdge("ppt", "__end__")
workflow.addEdge("image", "__end__")
workflow.addEdge("pdfRag", "__end__")
workflow.addEdge("imageAnalyzer", "__end__")

export const graph = workflow.compile()
