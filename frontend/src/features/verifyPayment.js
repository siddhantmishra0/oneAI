import api from "../../utils/axios.js"

export const verifyPayment = async (payload) => {
    try {
        const { data } = await api.post("/api/billing/verify", payload)
        return data
    } catch (error) {
        const message = error?.response?.data?.message || error?.message || "Payment verification failed"
        throw new Error(message, { cause: error })
    }
}
