import axios from "axios"

export const reserveCredits = async (userId, agent) => {
    try {
        const { data } = await axios.post(`${process.env.AUTH_SERVICE}/deduct-credits`, { userId, agent })
        return data
    } catch (error) {
        const status = error.response?.status || 500
        const message = error.response?.data?.message || "Failed to verify credits"
        const err = new Error(message)
        err.status = status
        err.data = { success: false, message }
        throw err
    }
}

export const refundCredits = async (userId, agent) => {
    try {
        const { data } = await axios.post(`${process.env.AUTH_SERVICE}/refund-credits`, { userId, agent })
        return data
    } catch (error) {
        console.log("refundCredits error:", error?.response?.data || error.message)
        return null
    }
}

export const deductCredits = reserveCredits
