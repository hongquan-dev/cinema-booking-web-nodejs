import axiosClient from "../api/axiosClient";

const bookingApi = {
    getSeatLayout: (showtimeId) => {
        const url = `/api/bookings/seat-layout/${showtimeId}`;
        return axiosClient.get(url);
    },

    getAllWithFilter: (date, movieTitle, orderCode, page, size) => {
        const url = `/api/bookings/order`;
        return axiosClient.get(url, { params: { date, movieTitle, orderCode, page, size } });
    },

    getOrderDetailsById: (orderId) => {
        const url = `/api/bookings/order/${orderId}`;
        return axiosClient.get(url);
    },

    // The user comes from the JWT (OWASP A01-6), never from the client
    getUserTickets: (page, size) => {
        const url = `/api/bookings/my-tickets`;
        return axiosClient.get(url, { params: { page, size } });
    },

    cancelTicket: (orderCode) => {
        const url = `/api/bookings/cancel/${orderCode}`;
        return axiosClient.put(url);
    }
}

export default bookingApi;
