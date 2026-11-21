import axiosClient from "../api/axiosClient";

const userApi = {
    getById: (id) => {
        return axiosClient.get(`/api/admin/users/${id}`);
    },

    updateProfile: (id, userData) => {
        return axiosClient.put(`/api/admin/users/${id}`, userData);
    },

    updateAvatar: (id, imageFile) => {
        const formData = new FormData();

        if (imageFile) {
            formData.append("file", imageFile);
        }

        return axiosClient.put(`/api/admin/users/${id}/avatar`, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });
    },

    changePassword: (id, passwordData) => {
        return axiosClient.post(`/api/users/change-password/${id}`, passwordData);
    },

    requestVerification: (id) => {
        return axiosClient.post(`/api/users/${id}/send-verification`);
    },

    verifyUser: (token) => {
        return axiosClient.get("/api/admin/users/verify", {
            params: {
                token: token,
            },
        });
    },

    getAll: (page = 1, size = 10, fullName, email, phoneNumber) => {
        return axiosClient.get("/api/admin/users", {
            params: {
                page: page,
                size: size,
                fullName: fullName,
                email: email,
                phoneNumber: phoneNumber,
            },
        });
    },
};

export default userApi;