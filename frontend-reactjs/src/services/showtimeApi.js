import axiosClient from "../api/axiosClient";

const showtimeApi = {
    getAll: (page = 1, size = 10, movieName = "", roomName = "", cinemaName = "") => {
        const url = "/api/admin/showtimes";
        return axiosClient.get(url, {
            params: {
                page,
                size,
                movieName,
                roomName,
                cinemaName
            }
        });
    },

    getById: (id) => {
        const url = `/api/showtimes/detail/${id}`;
        return axiosClient.get(url);
    },

    create: (data) => {
        const url = "/api/admin/showtimes";
        return axiosClient.post(url, data);
    },

    update: (id, data) => {
        const url = `/api/admin/showtimes/${id}`;
        return axiosClient.put(url, data);
    },

    delete: (id) => {
        const url = `/api/admin/showtimes/${id}`;
        return axiosClient.delete(url);
    },

    getByRoom: (roomId, page = 1, size = 5) => {
        const url = `/api/admin/showtimes/rooms/${roomId}`;
        return axiosClient.get(url, { params: { page, size } });
    },

    getByCinema: (cinemaId, page = 1, size = 10) => {
        const url = `/api/showtimes/cinema/${cinemaId}`;
        return axiosClient.get(url, { params: { page, size } });
    },

    getGrouped: (cinemaId, date) => {
        const url = `/api/showtimes/grouped?cinemaId=${cinemaId}&date=${date}`;
        return axiosClient.get(url);
    },

    getShowtimesByMovie: (cinemaId, movieId, roomType, date) => {
        const url = `/api/showtimes/grouped/${movieId}`;
        return axiosClient.get(url, { params: { cinemaId, roomType, date } });
    }
};

export default showtimeApi;
