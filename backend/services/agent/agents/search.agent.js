import { checkAgentLimit } from "../config/agentLimit.js"
import { searchTool } from "../config/tavily.js"
import { refundCredits, reserveCredits } from "../utils/deductCredits.js"

export const searchAgent = async (state) => {
    let reserved = false
    let credits = state.credits
    try {
        await checkAgentLimit(state.userId, "search")
        const creditRes = await reserveCredits(state.userId, "search")
        reserved = true
        credits = creditRes?.credits

        state.emit?.("step", { stage: "searching", label: "Searching the web..." })
        const results = await searchTool.invoke({ query: state.prompt })
        return {
            ...state,
            searchResults: results,
            searchError: false,
            images: results?.images || [],
            credits
        }
    } catch (error) {
        if (reserved) await refundCredits(state.userId, "search")
        console.log(error)
        return {
            ...state,
            aiResponse: error?.data?.message || error?.message || "Failed to search",
            searchResults: null,
            searchError: true,
            images: []
        }
    }
}
