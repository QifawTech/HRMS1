import api from "./axios";

export const applyWfhRequest = (data) => api.post("/wfh/apply", data);
export const getMyWfhRequests = () => api.get("/wfh/my-requests");
export const getAllWfhRequests = (params) => api.get("/wfh/all", { params });
export const updateWfhRequestStatus = (id, data) =>
  api.put(`/wfh/${id}/status`, data);