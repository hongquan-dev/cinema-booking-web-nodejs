import axiosClient from "../api/axiosClient";

const cinemaApi = {
  create: (cinemaData) => {
    return axiosClient.post("/api/admin/cinemas", cinemaData);
  },

  getAll: (page = 1, size = 5, search) => {
    return axiosClient.get("/api/admin/cinemas", {
      params: {
        page: page,
        size: size,
        search: search,
      },
    });
  },

  getById: (id) => {
    return axiosClient.get(`/api/admin/cinemas/${id}`);
  },

  update: (id, cinemaData) => {
    return axiosClient.put(`/api/admin/cinemas/${id}`, cinemaData);
  },

  delete: (id) => {
    return axiosClient.delete(`/api/admin/cinemas/${id}`);
  },

  getOldestId: () => {
    return axiosClient.get("/api/admin/cinemas/oldest-id");
  },
};

export default cinemaApi;
