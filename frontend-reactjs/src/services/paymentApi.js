import axiosClient from "../api/axiosClient";

const paymentApi = {
    createPaymentUrl: (paymentData) => {
        const url = "/api/payment/create-url";
        return axiosClient.post(url, paymentData);
    },

    // Đơn chưa thanh toán (PENDING) của người dùng hiện tại: { data: PendingOrder | null }
    getPendingOrder: () => {
        return axiosClient.get("/api/payment/pending");
    },

    // Đơn của chính mình kèm mã QR chuyển khoản: { data: { status, transfer: { qrContent, ... } | null, ... } }.
    // Đơn chuyển sang BOOKED khi backend nhận webhook của SePay.
    getQrOrder: (orderCode) => {
        return axiosClient.get(`/api/payment/sepay/${encodeURIComponent(orderCode)}`);
    },

    // Thanh toán tiếp đơn PENDING của chính mình bằng phương thức đã chọn (cùng mã đơn, giữ nguyên hạn ban đầu)
    resumePayment: (orderCode) => {
        return axiosClient.post(`/api/payment/resume/${encodeURIComponent(orderCode)}`);
    },

    // Gửi NGUYÊN chuỗi vnp_* (kể cả vnp_SecureHash) để backend kiểm chữ ký; backend chỉ đọc trạng thái đơn,
    // việc xác nhận đơn do IPN của VNPay thực hiện (A08-1, A08-4).
    verifyPayment: (searchParams) => {
        const params = new URLSearchParams();
        for (const [key, value] of new URLSearchParams(searchParams)) {
            if (key.startsWith('vnp_')) params.append(key, value);
        }
        return axiosClient.get(`/api/payment/vnpay-callback?${params.toString()}`);
    }
};

export default paymentApi;