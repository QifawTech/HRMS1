import { useState, useEffect, useCallback } from "react";
import {
  Check,
  X,
  Search,
  CalendarDays,
  Clock,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Users,
  AlertTriangle,
  Home,
  RefreshCw,
  MoreHorizontal,
  Send,
} from "lucide-react";
import Layout from "../../components/layout/Layout";
import Modal from "../../components/common/Modal";
import Toast from "../../components/common/Toast";
import * as api from "../../api/leaveApi";
import * as wfhApi from "../../api/wfhApi";
import * as shiftApiModule from "../../api/shiftApi";
import { formatDate, formatDateTime } from "../../utils/dateUtils";

const FONT = "'Inter', 'Segoe UI', -apple-system, sans-serif";
const SHIFT_REQUESTS_STORAGE_KEY = "erp_shift_change_requests";
const OTHER_REQUESTS_STORAGE_KEY = "erp_other_requests";

const formatTimeTo12Hour = (rawTime) => {
  if (!rawTime || typeof rawTime !== "string") return "";
  const trimmed = rawTime.trim();
  if (!trimmed) return "";

  const amPmMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (amPmMatch) {
    const hour = String(amPmMatch[1]).padStart(2, "0");
    const minute = amPmMatch[2];
    const period = amPmMatch[3].toUpperCase();
    return `${hour}:${minute} ${period}`;
  }

  const twentyFourMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (twentyFourMatch) {
    let hourNum = parseInt(twentyFourMatch[1], 10);
    const minute = twentyFourMatch[2];
    if (hourNum >= 0 && hourNum <= 23) {
      const period = hourNum >= 12 ? "PM" : "AM";
      hourNum = hourNum % 12;
      if (hourNum === 0) hourNum = 12;
      return `${String(hourNum).padStart(2, "0")}:${minute} ${period}`;
    }
  }

  return trimmed;
};

const readShiftChangeRequestsLocal = () => {
  try {
    const raw = localStorage.getItem(SHIFT_REQUESTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const readOtherRequestsLocal = () => {
  try {
    const raw = localStorage.getItem(OTHER_REQUESTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const fetchAllShiftChangeRequests = async () => {
  const localList = readShiftChangeRequestsLocal();
  const candidateFns = [
    shiftApiModule.getAllShiftChanges,
    shiftApiModule.listShiftChangeRequests,
    shiftApiModule.getShiftChangeRequests,
  ].filter((fn) => typeof fn === "function");

  for (const fn of candidateFns) {
    try {
      const res = await fn();
      const apiData = res?.data?.requests || res?.data?.items || res?.data;
      if (Array.isArray(apiData)) {
        const seenIds = new Set(apiData.map((item) => String(item._id || item.id)));
        return [
          ...apiData,
          ...localList.filter((item) => !seenIds.has(String(item._id || item.id))),
        ];
      }
    } catch {}
  }

  return localList;
};

const fetchAllOtherRequests = async () => {
  const localList = readOtherRequestsLocal();
  if (typeof shiftApiModule.getAllOtherRequests === "function") {
    try {
      const res = await shiftApiModule.getAllOtherRequests();
      const apiData = res?.data?.requests || res?.data?.items || res?.data;
      if (Array.isArray(apiData)) {
        try {
          localStorage.setItem(OTHER_REQUESTS_STORAGE_KEY, JSON.stringify(apiData));
        } catch {}
        return apiData;
      }
    } catch {}
  }
  return localList;
};

const fetchAllPunchRequests = async () => {
  if (typeof shiftApiModule.getAllPunchRequests === "function") {
    try {
      const res = await shiftApiModule.getAllPunchRequests();
      const apiData = res?.data?.requests || res?.data?.items || res?.data;
      if (Array.isArray(apiData)) {
        return apiData;
      }
    } catch {}
  }
  return [];
};

const statusBadge = (status) => {
  switch (status) {
    case "Pending":
      return (
        <span
          className="erp-badge"
          style={{ background: "#fef3c7", color: "#92400e" }}
        >
          <Clock size={11} /> Pending
        </span>
      );
    case "Approved":
      return (
        <span className="erp-badge erp-badge-green">
          <CheckCircle2 size={11} /> Approved
        </span>
      );
    case "Rejected":
      return (
        <span
          className="erp-badge"
          style={{ background: "#fee2e2", color: "#991b1b" }}
        >
          <XCircle size={11} /> Rejected
        </span>
      );
    case "Cancelled":
      return <span className="erp-badge erp-badge-gray">Cancelled</span>;
    default:
      return <span className="erp-badge erp-badge-gray">{status}</span>;
  }
};

const PastDateBadge = () => (
  <span
    style={{
      fontSize: 10,
      marginLeft: 4,
      marginTop: 4,
      background: "#fef2f2",
      color: "#dc2626",
      border: "1px solid #fecaca",
      padding: "1px 6px",
      borderRadius: 4,
      display: "inline-block",
      fontWeight: 700,
    }}
  >
    PAST DATE
  </span>
);

const StatCard = ({ label, value, icon: Icon, color, bg, active, onClick }) => (
  <div className="col-6 col-md-3">
    <div
      className="erp-card erp-stat-card"
      style={{
        cursor: onClick ? "pointer" : "default",
        border: active ? `2px solid ${color}` : "1px solid var(--border)",
      }}
      onClick={onClick}
    >
      <div>
        <p className="erp-stat-label">{label}</p>
        <p className="erp-stat-value">{value}</p>
      </div>
      <div className="erp-stat-icon" style={{ backgroundColor: bg, color }}>
        <Icon size={20} />
      </div>
    </div>
  </div>
);

const LeaveRequestsTab = ({ setParentToast, onStatsSync }) => {
  const [leaves, setLeaves] = useState([]);
  const [stats, setStats] = useState({
    pending: 0,
    approved: 0,
    rejected: 0,
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("");
  const [search, setSearch] = useState("");
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewAction, setReviewAction] = useState("Approved");
  const [reviewComment, setReviewComment] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [lRes, sRes] = await Promise.all([
        api.getAllLeaves(filterStatus, search),
        api.getLeaveStats(),
      ]);
      const leaveData = Array.isArray(lRes.data) ? lRes.data : [];
      const statsData = sRes.data || {};
      setLeaves(leaveData);
      setStats(statsData);
      if (typeof onStatsSync === "function") {
        onStatsSync(statsData.pending || 0);
      }
    } catch (e) {
      setParentToast({ message: "Failed to load", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [filterStatus, search, setParentToast, onStatsSync]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const openReview = (leave, action) => {
    setReviewTarget(leave);
    setReviewAction(action);
    setReviewComment("");
  };

  const submitReview = async () => {
    if (!reviewTarget) return;
    try {
      await api.reviewLeave(reviewTarget._id, reviewAction, reviewComment);
      setParentToast({
        message: `Leave ${reviewAction.toLowerCase()} successfully`,
        type: "success",
      });
      setReviewTarget(null);
      load();
    } catch (err) {
      setParentToast({
        message: err.response?.data?.error || "Failed",
        type: "error",
      });
    }
  };

  return (
    <div className="lm-page">
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
        <div>
          <h5 style={{ fontWeight: 700, margin: 0, fontSize: 16 }}>
            Leave Requests
          </h5>
          <p className="erp-page-subtitle mb-0">
            Review and manage employee leave requests
          </p>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <StatCard
          label="Pending"
          value={stats.pending || 0}
          icon={Clock}
          color="#d97706"
          bg="#fef3c7"
          active={filterStatus === "Pending"}
          onClick={() =>
            setFilterStatus(filterStatus === "Pending" ? "" : "Pending")
          }
        />
        <StatCard
          label="Approved"
          value={stats.approved || 0}
          icon={CheckCircle2}
          color="#059669"
          bg="#ecfdf5"
          active={filterStatus === "Approved"}
          onClick={() =>
            setFilterStatus(filterStatus === "Approved" ? "" : "Approved")
          }
        />
        <StatCard
          label="Rejected"
          value={stats.rejected || 0}
          icon={XCircle}
          color="#dc2626"
          bg="#fef2f2"
          active={filterStatus === "Rejected"}
          onClick={() =>
            setFilterStatus(filterStatus === "Rejected" ? "" : "Rejected")
          }
        />
        <StatCard
          label="Total"
          value={stats.total || 0}
          icon={Users}
          color="#4f46e5"
          bg="#eef2ff"
          active={filterStatus === ""}
          onClick={() => setFilterStatus("")}
        />
      </div>

      <div className="erp-card mb-3" style={{ padding: 12 }}>
        <div className="row g-2">
          <div className="col-12 col-md-4">
            <select
              className="erp-input"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              style={{ fontFamily: FONT }}
            >
              <option value="">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
          <div className="col-12 col-md-8">
            <div className="erp-input-wrapper">
              <Search size={16} className="erp-input-icon" />
              <input
                className="erp-input"
                placeholder="Search by employee name or code..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ fontFamily: FONT }}
              />
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div
          className="erp-card text-center py-5"
          style={{ color: "#6b7280" }}
        >
          <div className="spinner-border spinner-border-sm me-2" />
          Loading...
        </div>
      ) : leaves.length === 0 ? (
        <div className="erp-card text-center py-5">
          <CalendarDays
            size={42}
            color="#d1d5db"
            style={{ marginBottom: 12 }}
          />
          <h5 style={{ fontWeight: 600 }}>No leave requests</h5>
          <p style={{ color: "#6b7280", margin: 0 }}>
            {filterStatus
              ? `No ${filterStatus.toLowerCase()} leave requests`
              : "Nothing to review at the moment"}
          </p>
        </div>
      ) : (
        <>
          <div
            className="erp-card d-none d-lg-block"
            style={{ padding: 0, overflow: "hidden" }}
          >
            <div className="table-responsive">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Type</th>
                    <th>Dates</th>
                    <th>Days</th>
                    <th>Reason</th>
                    <th>Status / Reviewed By</th>
                    <th style={{ width: 100 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {leaves.map((l) => (
                    <tr key={l._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {l.employee_name}
                        </div>
                        <div style={{ fontSize: 12, color: "#6b7280" }}>
                          {l.employee_code}
                        </div>
                      </td>
                      <td>
                        <strong>{l.leave_type_name}</strong>
                        {l.is_same_day && (
                          <div
                            style={{
                              fontSize: 10,
                              marginTop: 4,
                              background: "#fef3c7",
                              color: "#92400e",
                              padding: "1px 6px",
                              borderRadius: 4,
                              display: "inline-block",
                              fontWeight: 700,
                            }}
                          >
                            SAME DAY
                          </div>
                        )}
                        {l.is_past_date && <PastDateBadge />}
                      </td>
                      <td style={{ fontSize: 12.5 }}>
                        {formatDate(l.start_date)}
                        <br />
                        <span style={{ color: "#9ca3af" }}>to</span>{" "}
                        {formatDate(l.end_date)}
                      </td>
                      <td>
                        <span className="erp-badge erp-badge-blue">
                          {l.total_days}d
                        </span>
                      </td>
                      <td
                        style={{
                          fontSize: 12.5,
                          color: "#6b7280",
                          maxWidth: 200,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {l.reason || "—"}
                      </td>
                      <td>
                        {statusBadge(l.status)}
                        {l.status !== "Pending" &&
                          l.status !== "Cancelled" && (
                            <>
                              {l.reviewer_name && (
                                <div
                                  style={{
                                    fontSize: 11,
                                    color: "#6b7280",
                                    marginTop: 4,
                                  }}
                                >
                                  by <strong>{l.reviewer_name}</strong>
                                </div>
                              )}
                              {l.reviewed_at && (
                                <div
                                  style={{
                                    fontSize: 10.5,
                                    color: "#9ca3af",
                                  }}
                                >
                                  {formatDateTime(l.reviewed_at)}
                                </div>
                              )}
                              {l.manager_comment && (
                                <div
                                  style={{
                                    fontSize: 11,
                                    color: "#6b7280",
                                    marginTop: 4,
                                    fontStyle: "italic",
                                    maxWidth: 200,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  "{l.manager_comment}"
                                </div>
                              )}
                            </>
                          )}
                      </td>
                      <td>
                        {l.status === "Pending" ? (
                          <div className="d-flex gap-1">
                            <button
                              className="erp-icon-btn"
                              onClick={() => openReview(l, "Approved")}
                              title="Approve"
                              style={{ color: "#059669" }}
                            >
                              <Check size={14} />
                            </button>
                            <button
                              className="erp-icon-btn erp-icon-btn-danger"
                              onClick={() => openReview(l, "Rejected")}
                              title="Reject"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <span style={{ fontSize: 11, color: "#9ca3af" }}>
                            •
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="d-lg-none">
            {leaves.map((l) => (
              <div key={l._id} className="lm-mobile-card">
                <div className="lm-mobile-head">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="lm-mobile-name">{l.employee_name}</div>
                    <div className="lm-mobile-code">{l.employee_code}</div>
                  </div>
                  <div style={{ flexShrink: 0 }}>
                    {statusBadge(l.status)}
                  </div>
                </div>

                <div className="lm-mobile-grid">
                  <div>
                    <div className="lm-field-label">Leave Type</div>
                    <div className="lm-field-value">
                      {l.leave_type_name || "—"}
                      {l.is_same_day && (
                        <span
                          style={{
                            marginLeft: 6,
                            fontSize: 9.5,
                            background: "#fef3c7",
                            color: "#92400e",
                            padding: "1px 5px",
                            borderRadius: 4,
                            fontWeight: 700,
                          }}
                        >
                          SAME DAY
                        </span>
                      )}
                      {l.is_past_date && (
                        <span
                          style={{
                            marginLeft: 6,
                            fontSize: 9.5,
                            background: "#fef2f2",
                            color: "#dc2626",
                            border: "1px solid #fecaca",
                            padding: "1px 5px",
                            borderRadius: 4,
                            fontWeight: 700,
                          }}
                        >
                          PAST DATE
                        </span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="lm-field-label">Total Days</div>
                    <div className="lm-field-value">{l.total_days}d</div>
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <div className="lm-field-label">Dates</div>
                    <div className="lm-field-value">
                      {formatDate(l.start_date)}{" "}
                      <span style={{ color: "#9ca3af", fontWeight: 400 }}>
                        to
                      </span>{" "}
                      {formatDate(l.end_date)}
                    </div>
                  </div>

                  {l.reason && (
                    <div style={{ gridColumn: "1 / -1" }}>
                      <div className="lm-field-label">Reason</div>
                      <div
                        className="lm-field-value"
                        style={{
                          fontWeight: 500,
                          color: "#475569",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {l.reason}
                      </div>
                    </div>
                  )}

                  {l.status !== "Pending" &&
                    l.status !== "Cancelled" &&
                    l.reviewer_name && (
                      <div style={{ gridColumn: "1 / -1" }}>
                        <div className="lm-field-label">Reviewed By</div>
                        <div className="lm-field-value">
                          {l.reviewer_name}
                          {l.reviewed_at && (
                            <span
                              style={{
                                fontSize: 11,
                                color: "#94a3b8",
                                marginLeft: 6,
                                fontWeight: 500,
                              }}
                            >
                              - {formatDateTime(l.reviewed_at)}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                  {l.manager_comment && (
                    <div style={{ gridColumn: "1 / -1" }}>
                      <div className="lm-field-label">Manager Comment</div>
                      <div
                        className="lm-field-value"
                        style={{
                          fontWeight: 500,
                          fontStyle: "italic",
                          color: "#475569",
                        }}
                      >
                        "{l.manager_comment}"
                      </div>
                    </div>
                  )}
                </div>

                {l.status === "Pending" && (
                  <div className="lm-mobile-actions">
                    <button
                      className="erp-btn"
                      onClick={() => openReview(l, "Approved")}
                      style={{
                        background: "#dcfce7",
                        color: "#166534",
                        border: "1px solid #86efac",
                      }}
                    >
                      <Check size={14} /> Approve
                    </button>
                    <button
                      className="erp-btn erp-btn-danger"
                      onClick={() => openReview(l, "Rejected")}
                    >
                      <X size={14} /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      <Modal
        open={!!reviewTarget}
        onClose={() => setReviewTarget(null)}
        title={
          reviewAction === "Approved" ? "Approve Leave" : "Reject Leave"
        }
        footer={
          <>
            <button
              className="erp-btn erp-btn-outline"
              onClick={() => setReviewTarget(null)}
              style={{ fontFamily: FONT }}
            >
              Cancel
            </button>
            <button
              className={`erp-btn ${
                reviewAction === "Approved"
                  ? "erp-btn-primary"
                  : "erp-btn-danger"
              }`}
              onClick={submitReview}
              style={{ fontFamily: FONT }}
            >
              {reviewAction === "Approved" ? "Approve" : "Reject"}
            </button>
          </>
        }
      >
        {reviewTarget && (
          <>
            {reviewTarget.is_same_day && (
              <div
                style={{
                  padding: 12,
                  background: "#fef3c7",
                  border: "1px solid #fde68a",
                  borderRadius: 8,
                  marginBottom: 12,
                  display: "flex",
                  gap: 8,
                  alignItems: "flex-start",
                  fontSize: 12.5,
                  color: "#92400e",
                  fontFamily: FONT,
                }}
              >
                <AlertTriangle
                  size={14}
                  style={{ flexShrink: 0, marginTop: 2 }}
                />
                <div>
                  <strong>Same-day request.</strong> Employee applied for
                  leave starting today.
                </div>
              </div>
            )}

            {reviewTarget.is_past_date && (
              <div
                style={{
                  padding: 12,
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  borderRadius: 8,
                  marginBottom: 12,
                  display: "flex",
                  gap: 8,
                  alignItems: "flex-start",
                  fontSize: 12.5,
                  color: "#991b1b",
                  fontFamily: FONT,
                }}
              >
                <AlertTriangle
                  size={14}
                  style={{ flexShrink: 0, marginTop: 2 }}
                />
                <div>
                  <strong>Past-date request.</strong> Employee applied for
                  leave for a past date. Please review carefully.
                </div>
              </div>
            )}

            <div
              style={{
                padding: 12,
                background: "#f9fafb",
                borderRadius: 8,
                marginBottom: 16,
                fontFamily: FONT,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 6,
                  fontSize: 13,
                }}
              >
                <span style={{ color: "#6b7280" }}>Employee</span>
                <strong>{reviewTarget.employee_name}</strong>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 6,
                  fontSize: 13,
                }}
              >
                <span style={{ color: "#6b7280" }}>Type</span>
                <strong>{reviewTarget.leave_type_name}</strong>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 6,
                  fontSize: 13,
                }}
              >
                <span style={{ color: "#6b7280" }}>Dates</span>
                <strong>
                  {formatDate(reviewTarget.start_date)} -{" "}
                  {formatDate(reviewTarget.end_date)}
                </strong>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 13,
                }}
              >
                <span style={{ color: "#6b7280" }}>Total Days</span>
                <strong>{reviewTarget.total_days}</strong>
              </div>
            </div>

            {reviewTarget.reason && (
              <div className="mb-3">
                <label className="erp-label">Employee's Reason</label>
                <div
                  style={{
                    padding: 10,
                    background: "#eef2ff",
                    borderRadius: 8,
                    fontSize: 13,
                    color: "#4338ca",
                    fontFamily: FONT,
                  }}
                >
                  {reviewTarget.reason}
                </div>
              </div>
            )}

            <div className="mb-3">
              <label className="erp-label">
                <MessageSquare
                  size={12}
                  style={{ display: "inline", marginRight: 4 }}
                />
                Comment (Optional)
              </label>
              <textarea
                className="erp-input"
                rows={3}
                placeholder="Add a comment for the employee..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                style={{ resize: "vertical", fontFamily: FONT }}
              />
            </div>
          </>
        )}
      </Modal>
    </div>
  );
};

const WfhRequestsTab = ({ setParentToast, onPendingSync }) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("All");

  const [actionModal, setActionModal] = useState({
    open: false,
    req: null,
    status: "Approved",
    note: "",
  });
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const params = statusFilter !== "All" ? { status: statusFilter } : {};
      const res = await wfhApi.getAllWfhRequests(params);
      const list = Array.isArray(res.data) ? res.data : [];
      setRequests(list);
      if (typeof onPendingSync === "function") {
        const pendingCount =
          statusFilter === "Pending"
            ? list.length
            : list.filter((item) => item.status === "Pending").length;
        onPendingSync(pendingCount);
      }
    } catch (err) {
      setParentToast({
        message: err.response?.data?.error || "Failed to load requests",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, setParentToast, onPendingSync]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const openActionModal = (req, status) => {
    setActionModal({
      open: true,
      req,
      status,
      note: "",
    });
  };

  const handleConfirmAction = async () => {
    if (!actionModal.req) return;
    setSubmitting(true);
    try {
      await wfhApi.updateWfhRequestStatus(actionModal.req._id, {
        status: actionModal.status,
        manager_note: actionModal.note.trim(),
      });
      setParentToast({
        message: `WFH request ${actionModal.status.toLowerCase()}!`,
        type: "success",
      });
      setActionModal({ open: false, req: null, status: "Approved", note: "" });
      loadRequests();
    } catch (err) {
      setParentToast({
        message: err.response?.data?.error || "Action failed",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status) => {
    if (status === "Approved") {
      return (
        <span className="erp-badge erp-badge-green">
          <CheckCircle2 size={12} style={{ marginRight: 4 }} />
          Approved
        </span>
      );
    }
    if (status === "Rejected") {
      return (
        <span className="erp-badge erp-badge-red">
          <XCircle size={12} style={{ marginRight: 4 }} />
          Rejected
        </span>
      );
    }
    return (
      <span className="erp-badge erp-badge-yellow">
        <Clock size={12} style={{ marginRight: 4 }} />
        Pending
      </span>
    );
  };

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h5 style={{ fontWeight: 700, margin: 0, fontSize: 16 }}>
            Work From Home Requests
          </h5>
          <p className="erp-page-subtitle mb-0">
            Review and approve employee Work From Home date requests
          </p>
        </div>

        <div className="d-flex gap-2 flex-wrap">
          {["All", "Pending", "Approved", "Rejected"].map((tab) => (
            <button
              key={tab}
              type="button"
              className={`erp-btn ${
                statusFilter === tab ? "erp-btn-primary" : "erp-btn-outline"
              }`}
              style={{ fontSize: 12.5, padding: "7px 14px" }}
              onClick={() => setStatusFilter(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="erp-card" style={{ padding: 0, overflow: "hidden" }}>
        <div
          style={{
            padding: "14px 18px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontWeight: 700,
            fontSize: 14,
          }}
        >
          <Home size={16} color="#0284c7" />
          <span>Work From Home Requests</span>
        </div>

        {loading ? (
          <div className="text-center py-5" style={{ color: "#9ca3af" }}>
            <div className="spinner-border spinner-border-sm me-2" />
            Loading requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="text-center py-5" style={{ color: "#9ca3af", fontSize: 13 }}>
            No WFH requests found.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="erp-table" style={{ fontFamily: FONT, marginBottom: 0 }}>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Dates</th>
                  <th>Days</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>
                        {r.employee_name || "Employee"}
                      </div>
                      <div style={{ fontSize: 11, color: "#64748b" }}>
                        {r.employee_code ? `${r.employee_code} • ` : ""}
                        {r.department_name || "—"}
                      </div>
                    </td>
                    <td style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                      <strong>{formatDate(r.start_date)}</strong>
                      {r.end_date && r.end_date !== r.start_date && (
                        <> → <strong>{formatDate(r.end_date)}</strong></>
                      )}
                    </td>
                    <td>
                      <span className="erp-badge erp-badge-blue">
                        {r.total_days || 1}d
                      </span>
                    </td>
                    <td style={{ fontSize: 12.5, maxWidth: 280 }}>
                      <div>{r.reason}</div>
                      {r.manager_note && (
                        <div
                          style={{
                            fontSize: 11,
                            color: "#64748b",
                            marginTop: 3,
                          }}
                        >
                          Note: {r.manager_note}
                        </div>
                      )}
                    </td>
                    <td>{getStatusBadge(r.status)}</td>
                    <td>
                      {r.status === "Pending" ? (
                        <div className="d-flex gap-2">
                          <button
                            type="button"
                            className="erp-btn erp-btn-primary"
                            style={{
                              fontSize: 12,
                              padding: "5px 10px",
                              background: "#059669",
                              borderColor: "#059669",
                            }}
                            onClick={() => openActionModal(r, "Approved")}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="erp-btn erp-btn-danger"
                            style={{ fontSize: 12, padding: "5px 10px" }}
                            onClick={() => openActionModal(r, "Rejected")}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: 12, color: "#94a3b8" }}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={actionModal.open}
        onClose={() =>
          setActionModal({ open: false, req: null, status: "Approved", note: "" })
        }
        title={`${actionModal.status} WFH Request`}
        footer={
          <>
            <button
              type="button"
              className="erp-btn erp-btn-outline"
              onClick={() =>
                setActionModal({
                  open: false,
                  req: null,
                  status: "Approved",
                  note: "",
                })
              }
            >
              Cancel
            </button>
            <button
              type="button"
              className={`erp-btn ${
                actionModal.status === "Approved"
                  ? "erp-btn-primary"
                  : "erp-btn-danger"
              }`}
              style={
                actionModal.status === "Approved"
                  ? { background: "#059669", borderColor: "#059669" }
                  : undefined
              }
              onClick={handleConfirmAction}
              disabled={submitting}
            >
              <Send size={13} />
              {submitting ? "Saving..." : `Confirm ${actionModal.status}`}
            </button>
          </>
        }
      >
        {actionModal.req && (
          <div>
            <div
              style={{
                padding: 12,
                borderRadius: 8,
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                marginBottom: 14,
                fontSize: 13,
              }}
            >
              <div>
                <strong>Employee:</strong> {actionModal.req.employee_name}
              </div>
              <div style={{ marginTop: 4 }}>
                <strong>Dates:</strong> {formatDate(actionModal.req.start_date)}
                {actionModal.req.end_date &&
                  actionModal.req.end_date !== actionModal.req.start_date && (
                    <> → {formatDate(actionModal.req.end_date)}</>
                  )}{" "}
                ({actionModal.req.total_days || 1}d)
              </div>
              <div style={{ marginTop: 4 }}>
                <strong>Reason:</strong> {actionModal.req.reason}
              </div>
            </div>

            <div>
              <label className="erp-label">Manager Note (Optional)</label>
              <textarea
                className="erp-input"
                rows={2}
                placeholder="Optional remark for employee..."
                value={actionModal.note}
                onChange={(e) =>
                  setActionModal((prev) => ({ ...prev, note: e.target.value }))
                }
                style={{ resize: "vertical" }}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

const ShiftChangeRequestsTab = ({ setParentToast, onPendingSync }) => {
  const [shiftRequests, setShiftRequests] = useState([]);

  const loadShiftRequests = useCallback(async () => {
    const list = await fetchAllShiftChangeRequests();
    setShiftRequests(list);
    if (typeof onPendingSync === "function") {
      onPendingSync(list.filter((r) => r.status === "Pending").length);
    }
  }, [onPendingSync]);

  useEffect(() => {
    loadShiftRequests();
    const handleUpdate = () => loadShiftRequests();
    window.addEventListener("shiftChangeRequestsUpdated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    const interval = setInterval(loadShiftRequests, 5000);
    return () => {
      window.removeEventListener("shiftChangeRequestsUpdated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
      clearInterval(interval);
    };
  }, [loadShiftRequests]);

  const handleStatusChange = async (id, nextStatus) => {
    const reviewFn =
      typeof shiftApiModule.reviewShiftChange === "function"
        ? shiftApiModule.reviewShiftChange
        : typeof shiftApiModule.updateShiftChangeStatus === "function"
        ? shiftApiModule.updateShiftChangeStatus
        : null;

    if (reviewFn) {
      try {
        await reviewFn(id, { status: nextStatus });
      } catch {}
    }

    const updated = shiftRequests.map((item) =>
      item._id === id
        ? { ...item, status: nextStatus, reviewed_at: new Date().toISOString() }
        : item
    );
    try {
      localStorage.setItem(SHIFT_REQUESTS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("shiftChangeRequestsUpdated"));
    } catch {}
    setShiftRequests(updated);
    if (typeof onPendingSync === "function") {
      onPendingSync(updated.filter((r) => r.status === "Pending").length);
    }
    setParentToast({
      message: `Shift change request ${nextStatus.toLowerCase()}!`,
      type: "success",
    });
  };

  return (
    <div>
      <div className="mb-3">
        <h5 style={{ fontWeight: 700, margin: 0, fontSize: 16 }}>
          Shift Change Requests
        </h5>
        <p className="erp-page-subtitle mb-0">
          Review and manage employee shift change requests
        </p>
      </div>

      {shiftRequests.length === 0 ? (
        <div className="erp-card text-center py-5" style={{ color: "#6b7280" }}>
          <RefreshCw size={36} style={{ opacity: 0.35, marginBottom: 10 }} />
          <div style={{ fontWeight: 600 }}>Shift Change Requests</div>
          <div style={{ fontSize: 12.5, marginTop: 4 }}>
            No shift change requests to review yet.
          </div>
        </div>
      ) : (
        <div className="erp-card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="table-responsive">
            <table className="erp-table" style={{ fontFamily: FONT, marginBottom: 0 }}>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Effective Date</th>
                  <th>Requested Shift</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {shiftRequests.map((req) => (
                  <tr key={req._id}>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>
                        {req.employee_name || "Employee"}
                      </div>
                      <div style={{ fontSize: 11, color: "#64748b" }}>
                        {req.employee_code ? `${req.employee_code} • ` : ""}
                        {req.department_name || "—"}
                      </div>
                    </td>
                    <td style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                      {formatDate(req.effective_date)}
                    </td>
                    <td style={{ fontSize: 12.5, fontWeight: 600 }}>
                      {req.requested_shift}
                    </td>
                    <td style={{ fontSize: 12.5, maxWidth: 260 }}>
                      {req.reason}
                    </td>
                    <td>{statusBadge(req.status)}</td>
                    <td>
                      {req.status === "Pending" ? (
                        <div className="d-flex gap-2">
                          <button
                            type="button"
                            className="erp-btn erp-btn-primary"
                            style={{
                              fontSize: 12,
                              padding: "5px 10px",
                              background: "#059669",
                              borderColor: "#059669",
                            }}
                            onClick={() => handleStatusChange(req._id, "Approved")}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="erp-btn erp-btn-danger"
                            style={{ fontSize: 12, padding: "5px 10px" }}
                            onClick={() => handleStatusChange(req._id, "Rejected")}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: 12, color: "#94a3b8" }}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

const PunchRequestsTab = ({ setParentToast, onPendingSync }) => {
  const [punchRequests, setPunchRequests] = useState([]);

  const loadPunchRequests = useCallback(async () => {
    const list = await fetchAllPunchRequests();
    setPunchRequests(list);
    if (typeof onPendingSync === "function") {
      onPendingSync(list.filter((r) => r.status === "Pending").length);
    }
  }, [onPendingSync]);

  useEffect(() => {
    loadPunchRequests();
    const interval = setInterval(loadPunchRequests, 5000);
    return () => clearInterval(interval);
  }, [loadPunchRequests]);

  const handleReview = async (id, nextStatus) => {
    if (typeof shiftApiModule.reviewPunchRequest !== "function") return;
    try {
      await shiftApiModule.reviewPunchRequest(id, { status: nextStatus });
      await loadPunchRequests();
      setParentToast({
        message:
          nextStatus === "Approved"
            ? "Punch approved & attendance hours recalculated!"
            : "Punch request rejected!",
        type: "success",
      });
    } catch (err) {
      setParentToast({
        message: err?.response?.data?.error || "Failed to review punch request",
        type: "error",
      });
    }
  };

  return (
    <div>
      <div className="mb-3">
        <h5 style={{ fontWeight: 700, margin: 0, fontSize: 16 }}>
          Punch In / Out Requests
        </h5>
        <p className="erp-page-subtitle mb-0">
          Approve missed punches to automatically recalculate working hours
        </p>
      </div>

      {punchRequests.length === 0 ? (
        <div className="erp-card text-center py-5" style={{ color: "#6b7280" }}>
          <Clock size={36} style={{ opacity: 0.35, marginBottom: 10 }} />
          <div style={{ fontWeight: 600 }}>Punch In / Out Requests</div>
          <div style={{ fontSize: 12.5, marginTop: 4 }}>
            No punch regularization requests to review yet.
          </div>
        </div>
      ) : (
        <div className="erp-card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="table-responsive">
            <table className="erp-table" style={{ fontFamily: FONT, marginBottom: 0 }}>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Time</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {punchRequests.map((req) => (
                  <tr key={req._id}>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>
                        {req.employee_name || "Employee"}
                      </div>
                      <div style={{ fontSize: 11, color: "#64748b" }}>
                        {req.employee_code ? `${req.employee_code} • ` : ""}
                        {req.department_name || "—"}
                      </div>
                    </td>
                    <td style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                      {formatDate(req.date)}
                    </td>
                    <td style={{ fontSize: 12, fontWeight: 600 }}>
                      {(req.punch_type || "").replace("_", " ")}
                    </td>
                    <td style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap" }}>
                      {req.punch_type === "BOTH"
                        ? `${formatTimeTo12Hour(req.requested_check_in) || "—"} → ${formatTimeTo12Hour(req.requested_check_out) || "—"}`
                        : formatTimeTo12Hour(req.requested_time) || "—"}
                    </td>
                    <td style={{ fontSize: 12.5, maxWidth: 240 }}>
                      {req.reason}
                    </td>
                    <td>{statusBadge(req.status)}</td>
                    <td>
                      {req.status === "Pending" ? (
                        <div className="d-flex gap-2">
                          <button
                            type="button"
                            className="erp-btn erp-btn-primary"
                            style={{
                              fontSize: 12,
                              padding: "5px 10px",
                              background: "#059669",
                              borderColor: "#059669",
                            }}
                            onClick={() => handleReview(req._id, "Approved")}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="erp-btn erp-btn-danger"
                            style={{ fontSize: 12, padding: "5px 10px" }}
                            onClick={() => handleReview(req._id, "Rejected")}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: 12, color: "#94a3b8" }}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

const OtherRequestsTab = ({ setParentToast, onPendingSync }) => {
  const [otherRequests, setOtherRequests] = useState([]);

  const loadOtherRequests = useCallback(async () => {
    const list = await fetchAllOtherRequests();
    setOtherRequests(list);
    if (typeof onPendingSync === "function") {
      onPendingSync(list.filter((r) => r.status === "Pending").length);
    }
  }, [onPendingSync]);

  useEffect(() => {
    loadOtherRequests();
    const handleUpdate = () => loadOtherRequests();
    window.addEventListener("otherRequestsUpdated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    const interval = setInterval(loadOtherRequests, 5000);
    return () => {
      window.removeEventListener("otherRequestsUpdated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
      clearInterval(interval);
    };
  }, [loadOtherRequests]);

  const handleStatusChange = async (id, nextStatus) => {
    if (typeof shiftApiModule.reviewOtherRequest === "function") {
      try {
        await shiftApiModule.reviewOtherRequest(id, { status: nextStatus });
        await loadOtherRequests();
        setParentToast({
          message: `Other request ${nextStatus.toLowerCase()}!`,
          type: "success",
        });
        return;
      } catch {}
    }

    const updated = otherRequests.map((item) =>
      item._id === id
        ? { ...item, status: nextStatus, reviewed_at: new Date().toISOString() }
        : item
    );
    try {
      localStorage.setItem(OTHER_REQUESTS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("otherRequestsUpdated"));
    } catch {}
    setOtherRequests(updated);
    if (typeof onPendingSync === "function") {
      onPendingSync(updated.filter((r) => r.status === "Pending").length);
    }
    setParentToast({
      message: `Other request ${nextStatus.toLowerCase()}!`,
      type: "success",
    });
  };

  return (
    <div>
      <div className="mb-3">
        <h5 style={{ fontWeight: 700, margin: 0, fontSize: 16 }}>
          Other Requests
        </h5>
        <p className="erp-page-subtitle mb-0">
          Review and manage employee general or special requests
        </p>
      </div>

      {otherRequests.length === 0 ? (
        <div className="erp-card text-center py-5" style={{ color: "#6b7280" }}>
          <MoreHorizontal size={36} style={{ opacity: 0.35, marginBottom: 10 }} />
          <div style={{ fontWeight: 600 }}>Other Requests</div>
          <div style={{ fontSize: 12.5, marginTop: 4 }}>
            No other requests to review yet.
          </div>
        </div>
      ) : (
        <div className="erp-card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="table-responsive">
            <table className="erp-table" style={{ fontFamily: FONT, marginBottom: 0 }}>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Subject</th>
                  <th>Details</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {otherRequests.map((req) => (
                  <tr key={req._id}>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>
                        {req.employee_name || "Employee"}
                      </div>
                      <div style={{ fontSize: 11, color: "#64748b" }}>
                        {req.employee_code ? `${req.employee_code} • ` : ""}
                        {req.department_name || "—"}
                      </div>
                    </td>
                    <td style={{ fontSize: 12.5, fontWeight: 600 }}>
                      {req.subject}
                    </td>
                    <td style={{ fontSize: 12.5, maxWidth: 280 }}>
                      {req.details}
                    </td>
                    <td>{statusBadge(req.status)}</td>
                    <td>
                      {req.status === "Pending" ? (
                        <div className="d-flex gap-2">
                          <button
                            type="button"
                            className="erp-btn erp-btn-primary"
                            style={{
                              fontSize: 12,
                              padding: "5px 10px",
                              background: "#059669",
                              borderColor: "#059669",
                            }}
                            onClick={() => handleStatusChange(req._id, "Approved")}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="erp-btn erp-btn-danger"
                            style={{ fontSize: 12, padding: "5px 10px" }}
                            onClick={() => handleStatusChange(req._id, "Rejected")}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: 12, color: "#94a3b8" }}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

const ManagerRequests = () => {
  const [activeTab, setActiveTab] = useState("leave");
  const [toast, setToast] = useState(null);
  const [tabPendingCounts, setTabPendingCounts] = useState({
    leave: 0,
    wfh: 0,
    shift: readShiftChangeRequestsLocal().filter((r) => r.status === "Pending")
      .length,
    punch: 0,
    others: readOtherRequestsLocal().filter((r) => r.status === "Pending")
      .length,
  });

  const syncTabCounts = useCallback(async () => {
    try {
      const [leaveStatsRes, wfhRes, shiftAll, punchAll, otherAll] =
        await Promise.allSettled([
          api.getLeaveStats ? api.getLeaveStats() : Promise.resolve({ data: {} }),
          wfhApi.getAllWfhRequests
            ? wfhApi.getAllWfhRequests({ status: "Pending" })
            : Promise.resolve({ data: [] }),
          fetchAllShiftChangeRequests(),
          fetchAllPunchRequests(),
          fetchAllOtherRequests(),
        ]);

      const leavePending =
        leaveStatsRes.status === "fulfilled"
          ? leaveStatsRes.value.data?.pending || 0
          : 0;
      const wfhPending =
        wfhRes.status === "fulfilled" && Array.isArray(wfhRes.value.data)
          ? wfhRes.value.data.length
          : 0;
      const shiftList =
        shiftAll.status === "fulfilled" && Array.isArray(shiftAll.value)
          ? shiftAll.value
          : [];
      const shiftPending = shiftList.filter(
        (r) => r.status === "Pending"
      ).length;
      const punchList =
        punchAll.status === "fulfilled" && Array.isArray(punchAll.value)
          ? punchAll.value
          : [];
      const punchPending = punchList.filter(
        (r) => r.status === "Pending"
      ).length;
      const otherList =
        otherAll.status === "fulfilled" && Array.isArray(otherAll.value)
          ? otherAll.value
          : [];
      const otherPending = otherList.filter(
        (r) => r.status === "Pending"
      ).length;

      setTabPendingCounts((prev) => ({
        ...prev,
        leave: leavePending,
        wfh: wfhPending,
        shift: shiftPending,
        punch: punchPending,
        others: otherPending,
      }));
    } catch {}
  }, []);

  useEffect(() => {
    syncTabCounts();
    const handleSync = () => {
      syncTabCounts();
    };
    window.addEventListener("shiftChangeRequestsUpdated", handleSync);
    window.addEventListener("otherRequestsUpdated", handleSync);
    window.addEventListener("storage", handleSync);
    const interval = setInterval(syncTabCounts, 5000);
    return () => {
      window.removeEventListener("shiftChangeRequestsUpdated", handleSync);
      window.removeEventListener("otherRequestsUpdated", handleSync);
      window.removeEventListener("storage", handleSync);
      clearInterval(interval);
    };
  }, [syncTabCounts]);

  const handleLeavePendingSync = useCallback((pendingCount) => {
    setTabPendingCounts((prev) => ({ ...prev, leave: pendingCount || 0 }));
  }, []);

  const handleWfhPendingSync = useCallback((pendingCount) => {
    setTabPendingCounts((prev) => ({ ...prev, wfh: pendingCount || 0 }));
  }, []);

  const handleShiftPendingSync = useCallback((pendingCount) => {
    setTabPendingCounts((prev) => ({ ...prev, shift: pendingCount || 0 }));
  }, []);

  const handlePunchPendingSync = useCallback((pendingCount) => {
    setTabPendingCounts((prev) => ({ ...prev, punch: pendingCount || 0 }));
  }, []);

  const handleOtherPendingSync = useCallback((pendingCount) => {
    setTabPendingCounts((prev) => ({ ...prev, others: pendingCount || 0 }));
  }, []);

  const tabs = [
    { key: "leave", label: "Leave Requests", Icon: CalendarDays },
    { key: "wfh", label: "WFH Requests", Icon: Home },
    { key: "shift", label: "Shift Change", Icon: RefreshCw },
    { key: "punch", label: "Punch In/Out", Icon: Clock },
    { key: "others", label: "Others", Icon: MoreHorizontal },
  ];

  return (
    <Layout>
      <style>{`
        .lm-page * { font-family: ${FONT}; }
        .lm-page { font-family: ${FONT}; }

        .lm-mobile-card {
          padding: 14px;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          background: #fff;
          margin-bottom: 10px;
          font-family: ${FONT};
        }
        .lm-mobile-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 10px;
        }
        .lm-mobile-name {
          font-weight: 700;
          font-size: 14.5px;
          color: #0f172a;
        }
        .lm-mobile-code {
          font-size: 11.5px;
          color: #6b7280;
          margin-top: 2px;
        }
        .lm-mobile-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px 12px;
          font-size: 12.5;
          padding-top: 10px;
          border-top: 1px dashed #f1f5f9;
        }
        .lm-field-label {
          font-size: 10px;
          color: #94a3b8;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.3px;
        }
        .lm-field-value {
          font-weight: 600;
          margin-top: 2px;
          color: #0f172a;
        }
        .lm-mobile-actions {
          display: flex;
          gap: 8px;
          margin-top: 12px;
          padding-top: 12px;
          border-top: 1px dashed #f1f5f9;
        }
        .lm-mobile-actions .erp-btn {
          flex: 1;
          justify-content: center;
          font-family: ${FONT};
          font-size: 13px;
          padding: 9px;
        }

        @media (max-width: 767px) {
          .lm-page .erp-page-title { font-size: 22px; }
          .lm-page .erp-page-subtitle { font-size: 12.5px; }
          .lm-page .erp-stat-value { font-size: 20px; }
          .lm-page .erp-stat-label { font-size: 10.5px; }
        }
      `}</style>

      <div style={{ fontFamily: FONT }}>
        <div className="mb-3">
          <h1 className="erp-page-title">Requests</h1>
          <p className="erp-page-subtitle mb-0">
            Review and manage Leave, WFH, Shift Change, Punch In/Out, and other employee requests
          </p>
        </div>

        <div className="erp-card mb-4" style={{ padding: 6 }}>
          <div className="d-flex gap-2 flex-wrap">
            {tabs.map(({ key, label, Icon }) => {
              const isActive = activeTab === key;
              const pendingBadge = tabPendingCounts[key] || 0;
              return (
                <button
                  key={key}
                  type="button"
                  className="erp-btn"
                  onClick={() => setActiveTab(key)}
                  style={{
                    background: isActive ? "var(--primary)" : "transparent",
                    color: isActive ? "#ffffff" : "var(--text-primary)",
                    border: "none",
                    padding: "8px 14px",
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  <Icon size={15} />
                  <span>{label}</span>
                  {pendingBadge > 0 && (
                    <span
                      style={{
                        marginLeft: 4,
                        background: isActive ? "#ffffff" : "#4f46e5",
                        color: isActive ? "var(--primary)" : "#ffffff",
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: "1px 7px",
                        borderRadius: 999,
                        lineHeight: 1.4,
                      }}
                    >
                      {pendingBadge > 99 ? "99+" : pendingBadge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {activeTab === "leave" && (
          <LeaveRequestsTab
            setParentToast={setToast}
            onStatsSync={handleLeavePendingSync}
          />
        )}
        {activeTab === "wfh" && (
          <WfhRequestsTab
            setParentToast={setToast}
            onPendingSync={handleWfhPendingSync}
          />
        )}
        {activeTab === "shift" && (
          <ShiftChangeRequestsTab
            setParentToast={setToast}
            onPendingSync={handleShiftPendingSync}
          />
        )}
        {activeTab === "punch" && (
          <PunchRequestsTab
            setParentToast={setToast}
            onPendingSync={handlePunchPendingSync}
          />
        )}
        {activeTab === "others" && (
          <OtherRequestsTab
            setParentToast={setToast}
            onPendingSync={handleOtherPendingSync}
          />
        )}

        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}
      </div>
    </Layout>
  );
};

export default ManagerRequests;