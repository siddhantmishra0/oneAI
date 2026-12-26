import api from "../../utils/axios.js"

export const createOrder = async (plan) => {
    try {
        const { data } = await api.post("/api/billing/create", { plan })
        return data
    } catch (error) {
        const message = error?.response?.data?.message || error?.message || "Failed to create order"
        throw new Error(message, { cause: error })
    }
}
