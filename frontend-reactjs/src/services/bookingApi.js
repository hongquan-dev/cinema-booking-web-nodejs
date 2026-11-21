import axiosClient from "../api/axiosClient";

const bookingApi = {
    getSeatLayout: (showtimeId) => {
        const url = `/api/bookings/seat-layout/${showtimeId}`;
        return axiosClient.get(url);
    },

    booking: (userId, showtimeId, seatIds, priceStandard, priceVip, priceSweetbox) => {
        const url = `/api/bookings/book`;
        return axiosClient.post(url, { userId, showtimeId, seatIds, priceStandard, priceVip, priceSweetbox });
    },

    getAllWithFilter: (date, movieTitle, orderCode, page, size) => {
        const url = `/api/bookings/order`;
        return axiosClient.get(url, { params: { date, movieTitle, orderCode, page, size } });
    },

    getOrderDetailsById: (orderId) => {
        const url = `/api/bookings/order/${orderId}`;
        return axiosClient.get(url);
    },

    getUserTickets: (userId, page, size) => {
        const url = `/api/bookings/my-tickets/${userId}`;
        return axiosClient.get(url, { params: { page, size } });
    },

    cancelTicket: (orderCode) => {
        const url = `/api/bookings/cancel/${orderCode}`;
        return axiosClient.put(url);
    }
}

export default bookingApi;
