import api from "./axios";

export const listShifts = () => api.get("/shifts");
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

// ============================================
// OTHER REQUESTS
// ============================================
export const applyOtherRequest = (payload) =>
  api.post("/shifts/other-requests", payload);

export const getMyOtherRequests = () => api.get("/shifts/other-requests/my");

export const getAllOtherRequests = (status = "") =>
  api.get("/shifts/other-requests", {
    params: status && status !== "All" ? { status } : {},
  });

export const reviewOtherRequest = (reqId, payload) =>
  api.put(`/shifts/other-requests/${reqId}/review`, payload);

// ============================================
// PUNCH IN/OUT (MISSED PUNCH) REQUESTS
// ============================================
export const applyPunchRequest = (payload) =>
  api.post("/shifts/punch-requests", payload);

export const getMyPunchRequests = () => api.get("/shifts/punch-requests/my");

export const getAllPunchRequests = (status = "") =>
  api.get("/shifts/punch-requests", {
    params: status && status !== "All" ? { status } : {},
  });

export const reviewPunchRequest = (reqId, payload) =>
  api.put(`/shifts/punch-requests/${reqId}/review`, payload);