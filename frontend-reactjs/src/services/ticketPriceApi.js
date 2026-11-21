import axiosClient from "../api/axiosClient";

const ticketPriceApi = {
    create: (priceData) => {
        return axiosClient.post("/api/admin/ticket-prices", priceData);
    },

    getAll: (page = 1, size = 10) => {
        return axiosClient.get("/api/admin/ticket-prices", {
            params: {
                page: page,
                size: size,
            },
        });
    },

    update: (id, priceData) => {
        return axiosClient.put(`/api/admin/ticket-prices/${id}`, priceData);
    },

    delete: (id) => {
        return axiosClient.delete(`/api/admin/ticket-prices/${id}`);
    },

    calculate: (criteria) => {
        return axiosClient.get("/api/admin/ticket-prices/calculate", {
            params: {
                movieFormat: criteria.movieFormat,
                seatType: criteria.seatType,
                dayType: criteria.dayType,
                customerType: criteria.customerType,
                startTime: criteria.startTime,
            },
        });
    },
};

export default ticketPriceApi;
