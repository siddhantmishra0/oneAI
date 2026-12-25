import axios from "axios"

export const getMessages = async (conversationId, userId) => {
    try {
        const headers = userId ? { "x-user-id": String(userId) } : {}
        const { data } = await axios.get(`${process.env.CHAT_SERVICE}/get-messages/${conversationId}`, { headers })
        return data
    } catch (error) {
        console.log(error?.response?.data || error.message);
        return []
    }
}
