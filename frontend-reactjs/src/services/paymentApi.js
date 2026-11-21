import axiosClient from "../api/axiosClient";

const paymentApi = {
    createPaymentUrl: (paymentData) => {
        const url = "/api/payment/create-url";
        return axiosClient.post(url, paymentData);
    },

    verifyPayment: (txnRef, responseCode) => {
        const url = `/api/payment/vnpay-callback?vnp_TxnRef=${txnRef}&vnp_ResponseCode=${responseCode}`;
        return axiosClient.get(url);
    }
};

export default paymentApi;