import api from "./axios";

export const getShifts = () => api.get("/shifts");

export const applyShiftChange = (payload) =>
  api.post("/shifts/change-requests", payload);

export const getMyShiftChanges = () => api.get("/shifts/change-requests/my");

export const getAllShiftChanges = (status = "") =>
  api.get("/shifts/change-requests", {
    params: status && status !== "All" ? { status } : {},
  });

export const reviewShiftChange = (reqId, payload) =>
  api.put(`/shifts/change-requests/${reqId}/review`, payload);