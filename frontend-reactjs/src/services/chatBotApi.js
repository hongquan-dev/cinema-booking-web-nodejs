import axiosClient from "../api/axiosClient";

const chatBotApi = {
    askChatbot: (userId, message) => {
        const url = "/api/chatbot/ask";
        const data = {
            userId: userId,
            message: message
        };
        return axiosClient.post(url, data);
    },

    getChatHistory: (userId, limit = 20) => {
        const url = `/api/chatbot/history/${userId}`;
        const params = {
            limit: limit
        };
        return axiosClient.get(url, { params });
    }
}

export default chatBotApi;