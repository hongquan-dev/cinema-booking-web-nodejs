import axiosClient from "../api/axiosClient";

const paymentApi = {
    createPaymentUrl: (paymentData) => {
        const url = "/api/payment/create-url";
        return axiosClient.post(url, paymentData);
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