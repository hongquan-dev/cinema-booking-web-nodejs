import axiosClient from "../api/axiosClient";

const roomApi = {
    create: (cinemaId, roomData) => {
        return axiosClient.post(`/api/admin/rooms/cinemas/${cinemaId}`, roomData);
    },

    getByCinema: (cinemaId, page = 1, size = 10, search = "") => {
        return axiosClient.get(`/api/admin/rooms/cinemas/${cinemaId}`, {
            params: {
                page: page,
                size: size,
                search: search,
            },
        });
    },

    getById: (id) => {
        return axiosClient.get(`/api/admin/rooms/${id}`);
    },

    update: (id, roomData) => {
        return axiosClient.put(`/api/admin/rooms/${id}`, roomData);
    },

    delete: (id) => {
        return axiosClient.delete(`/api/admin/rooms/${id}`);
    },

    generateSeats: (roomId) => {
        return axiosClient.post(`/api/admin/rooms/${roomId}/generate-seats`);
    },

    getSeats: (roomId) => {
        return axiosClient.get(`/api/admin/rooms/${roomId}/seats`);
    },

    updateSeats: (seatsData) => {
        return axiosClient.put(`/api/admin/rooms/seats/bulk-update`, seatsData);
    },
};

export default roomApi;
