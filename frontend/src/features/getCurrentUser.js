import api from "../../utils/axios.js"

const getCurrentUser = async () => {
    try {
        const {data} = await api.get("/api/me")
        return data

        // return response.data;
    } catch (error) {
        if (error.response && error.response.status === 401) {
            return null; // Not authenticated, don't log error
        }
        console.error("Error fetching current user:", error.message);
        return null;
    }
}

export default getCurrentUser