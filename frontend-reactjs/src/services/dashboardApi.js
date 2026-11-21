import axiosClient from "../api/axiosClient";

const dashboardApi = {
    getDailyRevenue: (date) => {
        return axiosClient.get("/api/admin/dashboard/revenue", {
            params: {
                date: date
            },
        });
    },

    getNewUsersCount: (startDate, endDate) => {
        return axiosClient.get("/api/admin/dashboard/new-users-count", {
            params: {
                startDate,
                endDate
            },
        });
    },

    getTotalTicketsCount: (startDate, endDate) => {
        return axiosClient.get("/api/admin/dashboard/tickets-count", {
            params: { startDate, endDate },
        });
    },

    getTotalRevenueCount: (startDate, endDate) => {
        return axiosClient.get("/api/admin/dashboard/revenue-range", {
            params: { startDate, endDate },
        });
    },

    getMovieRevenueReport: (page = 1, size = 5) => {
        return axiosClient.get("/api/admin/dashboard/movies-revenue", {
            params: {
                page,
                size
            },
        });
    },

    getCinemaRevenueReport: (page = 1, size = 5) => {
        return axiosClient.get("/api/admin/dashboard/cinemas-revenue", {
            params: {
                page,
                size
            },
        });
    },

    getCinemaRevenueByMonthRange: (startMonth, endMonth) => {
        return axiosClient.get("/api/admin/dashboard/revenue-range-list", {
            params: {
                startMonth,
                endMonth
            },
        });
    }
};

export default dashboardApi;