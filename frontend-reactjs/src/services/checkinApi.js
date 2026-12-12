import axiosClient from "../api/axiosClient";

// Counter check-in by QR code (backend: CheckinController / AdminCheckinController)
const checkinApi = {
    // Customer: QR token (from /checkin?t=...) or the 6-digit code shown at the counter
    scan: ({ token, code }) => axiosClient.post(`/api/checkin`, token ? { token } : { code }),

    // Admin (counter)
    createSession: (orderCode) => axiosClient.post(`/api/admin/checkin/sessions`, { orderCode }),
    getSession: (sessionId) => axiosClient.get(`/api/admin/checkin/sessions/${sessionId}`),
    cancelSession: (sessionId) => axiosClient.delete(`/api/admin/checkin/sessions/${sessionId}`),
    manualCheckin: (orderCode) => axiosClient.post(`/api/admin/checkin/orders/${encodeURIComponent(orderCode)}/manual`),
    recordPrint: (orderCode) => axiosClient.post(`/api/admin/checkin/orders/${encodeURIComponent(orderCode)}/print`),
};

export default checkinApi;
