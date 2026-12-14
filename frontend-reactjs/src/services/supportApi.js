import axiosClient from "../api/axiosClient";
import { openEventStream } from "../api/eventStream";

/**
 * One live connection shared by every component that subscribes to it. It is open only while somebody listens AND the
 * tab is visible: over HTTP/1.1 (local Docker) a browser allows 6 connections per site for all its tabs, and hidden
 * tabs would use them up. A tab that becomes visible again reconnects and gets "open", on which listeners reload.
 * Listeners receive { type: "open" } or an event of the server { type: "message" | "read", data }.
 */
function createSharedStream(path) {
    const listeners = new Set();
    let close = null;

    const emit = (event) => {
        for (const listener of [...listeners]) listener(event);
    };

    const update = () => {
        const wanted = listeners.size > 0 && document.visibilityState === "visible";
        if (wanted && !close) {
            close = openEventStream(path, { onOpen: () => emit({ type: "open" }), onEvent: emit });
        } else if (!wanted && close) {
            close();
            close = null;
        }
    };
    document.addEventListener("visibilitychange", update);

    return {
        subscribe(listener) {
            listeners.add(listener);
            update();
            return () => {
                listeners.delete(listener);
                update();
            };
        },
    };
}

const postImage = (url, file, content) => {
    const formData = new FormData();
    if (content) formData.append("content", content);
    formData.append("file", file);
    return axiosClient.post(url, formData, { headers: { "Content-Type": "multipart/form-data" } });
};

const getBlob = (url) => axiosClient.get(url, { responseType: "blob" });

const pageParams = (before) => ({ params: before ? { before } : {} });

// Customer: the conversation is always the one of the logged-in user (taken from the token by the server)
export const customerSupport = {
    stream: createSharedStream("/api/support/stream"),
    getSummary: () => axiosClient.get("/api/support/summary"),
    getMessages: (before) => axiosClient.get("/api/support/messages", pageParams(before)),
    sendMessage: (content) => axiosClient.post("/api/support/messages", { content }),
    sendImage: (file, content) => postImage("/api/support/images", file, content),
    getImage: (messageId) => getBlob(`/api/support/images/${messageId}`),
    markRead: (lastMessageId) => axiosClient.put("/api/support/read", { lastMessageId }),
};

export const adminSupport = {
    stream: createSharedStream("/api/admin/support/stream"),
    getUnread: () => axiosClient.get("/api/admin/support/unread"),
    getConversations: (limit) => axiosClient.get("/api/admin/support/conversations", { params: { limit } }),
    getMessages: (id, before) => axiosClient.get(`/api/admin/support/conversations/${id}/messages`, pageParams(before)),
    sendMessage: (id, content) => axiosClient.post(`/api/admin/support/conversations/${id}/messages`, { content }),
    sendImage: (id, file, content) => postImage(`/api/admin/support/conversations/${id}/images`, file, content),
    getImage: (messageId) => getBlob(`/api/admin/support/images/${messageId}`),
    markRead: (id, lastMessageId) => axiosClient.put(`/api/admin/support/conversations/${id}/read`, { lastMessageId }),
};
