import axiosClient from "../api/axiosClient";

const movieApi = {
  create: (movieData, imageFile) => {
    const formData = new FormData();

    const movieBlob = new Blob([JSON.stringify(movieData)], {
      type: "application/json",
    });
    formData.append("movie", movieBlob);

    if (imageFile) {
      formData.append("file", imageFile);
    }

    return axiosClient.post("/api/admin/movies", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
  },

  getAll: (page = 1, size = 10, search) => {
    return axiosClient.get("/api/admin/movies", {
      params: {
        page: page,
        size: size,
        search: search,
      },
    });
  },

  getById: (id) => {
    return axiosClient.get(`/api/admin/movies/${id}`);
  },

  update: (id, movieData, imageFile) => {
    const formData = new FormData();

    const movieBlob = new Blob([JSON.stringify(movieData)], {
      type: "application/json",
    });
    formData.append("movie", movieBlob);

    if (imageFile) {
      formData.append("file", imageFile);
    }

    return axiosClient.put(`/api/admin/movies/${id}`, formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
  },

  delete: (id) => {
    return axiosClient.delete(`/api/admin/movies/${id}`);
  },

  getMovieComingSoon: (date) => {
    return axiosClient.get("/api/movies/coming-soon", {
      params: {
        date
      },
    });
  }
};

export default movieApi;
