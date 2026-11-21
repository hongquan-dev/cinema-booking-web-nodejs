import axiosClient from "../api/axiosClient";

const authApi = {
  login: (username, password, rememberMe) => {
    const url = "/api/auth/login";
    return axiosClient.post(url, { username, password, rememberMe });
  },

  signup: (userData) => {
    const url = "/api/auth/signup";
    return axiosClient.post(url, userData);
  },

  logout: () => {
    const url = "/api/auth/logout";
    return axiosClient.post(url);
  },

  refresh: (refreshToken) => {
    const url = "/api/auth/refresh";
    return axiosClient.post(url, { refreshToken });
  },
};

export default authApi;
