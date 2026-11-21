import axiosClient from "../api/axiosClient";

const postApi = {
    create: (postData, imageFile) => {
        const formData = new FormData();

        const postBlob = new Blob([JSON.stringify(postData)], {
            type: "application/json",
        });
        formData.append("post", postBlob);

        if (imageFile) {
            formData.append("file", imageFile);
        }

        return axiosClient.post("/api/admin/posts", formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });
    },

    getAll: (page = 1, size = 10, search = "", status = "", category = "") => {
        return axiosClient.get("/api/admin/posts", {
            params: {
                page,
                size,
                search,
                status,
                category,
            },
        });
    },

    getById: (id) => {
        return axiosClient.get(`/api/admin/posts/${id}`);
    },

    update: (id, postData, imageFile) => {
        const formData = new FormData();

        const postBlob = new Blob([JSON.stringify(postData)], {
            type: "application/json",
        });
        formData.append("post", postBlob);

        if (imageFile) {
            formData.append("file", imageFile);
        }

        return axiosClient.put(`/api/admin/posts/${id}`, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });
    },

    delete: (id) => {
        return axiosClient.delete(`/api/admin/posts/${id}`);
    },
};

export default postApi;
