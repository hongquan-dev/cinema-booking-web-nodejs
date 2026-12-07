import axiosClient, { refreshAccessToken } from "../api/axiosClient";

const authApi = {
  login: (username, password, rememberMe) => {
    const url = "/api/auth/login";
    return axiosClient.post(url, { username, password, rememberMe }, { withCredentials: true });
  },

  signup: (userData) => {
    const url = "/api/auth/signup";
    return axiosClient.post(url, userData);
  },

  logout: () => {
    const url = "/api/auth/logout";
    return axiosClient.post(url, null, { withCredentials: true });
  },

  // OWASP A04-1: the refresh token is the HttpOnly cookie sent by the browser (withCredentials), never a JS value
  // Goes through the shared (cross-tab) refresh lock: a parallel refresh would replay a rotated cookie and the
  // backend would revoke every session as token theft.
  refresh: async () => {
    const accessToken = await refreshAccessToken(localStorage.getItem("accessToken"));
    return { accessToken };
  },
};

export default authApi;
