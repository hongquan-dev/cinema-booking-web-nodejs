import axiosClient from "../api/axiosClient";

const chatBotApi = {
    // The user comes from the JWT (OWASP A01-9), never from the client
    askChatbot: (message) => {
        const url = "/api/chatbot/ask";
        const data = {
            message: message
        };
        return axiosClient.post(url, data);
    },

    getChatHistory: (limit = 20) => {
        const url = `/api/chatbot/history`;
        const params = {
            limit: limit
        };
        return axiosClient.get(url, { params });
    }
}

export default chatBotApi;