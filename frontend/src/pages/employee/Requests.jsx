import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Home,
  Send,
  Clock,
  CheckCircle2,
  XCircle,
  CalendarDays,
  RefreshCw,
  MoreHorizontal,
  Plus,
  Ban,
  MessageSquare,
  User as UserIcon,
  AlertTriangle,
  Eye,
  Trash2,
  Mail,
} from "lucide-react";
import Layout from "../../components/layout/Layout";
import Modal from "../../components/common/Modal";
import Toast from "../../components/common/Toast";
import * as wfhApi from "../../api/wfhApi";
import * as leaveApi from "../../api/leaveApi";
import * as shiftApiModule from "../../api/shiftApi";
import { useAuth } from "../../hooks/useAuth";
import { formatDateTime, formatDate } from "../../utils/dateUtils";

const FONT = "'Inter', 'Segoe UI', -apple-system, sans-serif";
const SHIFT_REQUESTS_STORAGE_KEY = "erp_shift_change_requests";
const OTHER_REQUESTS_STORAGE_KEY = "erp_other_requests";

const HOURS_12 = Array.from({ length: 12 }, (_, i) =>
  String(i + 1).padStart(2, "0")
);
const MINUTES_60 = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0")
);

const formatShortDate = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
};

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

// Custom 12-Hour Picker (displays HH : MM AM/PM, stores/emits "HH:MM" 24h)
const Time12Input = ({ value, onChange }) => {
  const parse24 = (val) => {
    if (!val || !val.includes(":")) {
      return { hour: "", minute: "", period: "AM" };
    }
    const [hStr, mStr] = val.split(":");
    const h24 = parseInt(hStr, 10);
    const min = String(parseInt(mStr, 10) || 0).padStart(2, "0");
    if (Number.isNaN(h24)) return { hour: "", minute: "", period: "AM" };
    const period = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 || 12;
    return { hour: String(h12).padStart(2, "0"), minute: min, period };
  };

  const { hour, minute, period } = parse24(value);

  const emit = (nextHour, nextMin, nextPeriod) => {
    if (!nextHour) {
      onChange("");
      return;
    }
    let h = parseInt(nextHour, 10) % 12;
    if (nextPeriod === "PM") h += 12;
    const m = nextMin || "00";
    onChange(`${String(h).padStart(2, "0")}:${m}`);
  };

  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
      <select
        className="erp-input"
        style={{ padding: "8px 6px", fontSize: 13, fontWeight: 600 }}
        value={hour}
        onChange={(e) => emit(e.target.value, minute || "00", period)}
      >
        <option value="">HH</option>
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>

      <span style={{ fontWeight: 700, color: "#64748b" }}>:</span>

      <select
        className="erp-input"
        style={{ padding: "8px 6px", fontSize: 13, fontWeight: 600 }}
        value={minute}
        disabled={!hour}
        onChange={(e) => emit(hour, e.target.value, period)}
      >
        <option value="">MM</option>
        {MINUTES_60.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>

      <select
        className="erp-input"
        style={{
          padding: "8px 6px",
          fontSize: 12.5,
          fontWeight: 700,
          color: "#4f46e5",
          minWidth: 66,
        }}
        value={period}
        disabled={!hour}
        onChange={(e) => emit(hour, minute || "00", e.target.value)}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
};

const leaveStatusBadge = (status) => {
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
      return (
        <span className="erp-badge erp-badge-gray">
          <Ban size={11} /> Cancelled
        </span>
      );
    default:
      return <span className="erp-badge erp-badge-gray">{status}</span>;
  }
};

const emptyLeaveForm = {
  leave_type_id: "",
  start_date: new Date().toISOString().split("T")[0],
  end_date: new Date().toISOString().split("T")[0],
  reason: "",
};

const LeaveRequestSection = ({ setParentToast }) => {
  const [leaves, setLeaves] = useState([]);
  const [types, setTypes] = useState([]);
  const [stats, setStats] = useState([]);
  const [fyInfo, setFyInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyLeaveForm);
  const [saving, setSaving] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [viewTarget, setViewTarget] = useState(null);
  const [filterStatus, setFilterStatus] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [lRes, tRes, sRes, fyRes] = await Promise.all([
        leaveApi.getMyLeaves(),
        leaveApi.listLeaveTypes(),
        leaveApi.getMyLeaveStats(),
        leaveApi.getFinancialYear(),
      ]);
      setLeaves(Array.isArray(lRes.data) ? lRes.data : []);
      setTypes(Array.isArray(tRes.data) ? tRes.data : []);
      setStats(Array.isArray(sRes.data) ? sRes.data : []);
      setFyInfo(fyRes.data || null);
    } catch (e) {
      setParentToast({ message: "Failed to load leaves", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [setParentToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openApply = () => {
    setForm(emptyLeaveForm);
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.leave_type_id) {
      setParentToast({ message: "Select a leave type", type: "error" });
      return;
    }
    if (!form.start_date || !form.end_date) {
      setParentToast({ message: "Start and end dates required", type: "error" });
      return;
    }

    const todayStr = new Date().toISOString().split("T")[0];
    const isPast = form.start_date < todayStr;

    if (isPast) {
      if (!form.reason.trim() || form.reason.trim().length < 10) {
        setParentToast({
          message: "Reason is required (min 10 characters) for past date leave.",
          type: "error",
        });
        return;
      }
    }

    setSaving(true);
    try {
      await leaveApi.applyLeave(form);
      setParentToast({ message: "Leave request submitted!", type: "success" });
      setModalOpen(false);
      load();
    } catch (err) {
      setParentToast({
        message: err.response?.data?.error || "Failed to apply",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    try {
      await leaveApi.cancelLeave(cancelTarget._id);
      setParentToast({ message: "Leave cancelled", type: "success" });
      setCancelTarget(null);
      load();
    } catch (err) {
      setParentToast({
        message: err.response?.data?.error || "Failed to cancel",
        type: "error",
      });
    }
  };

  const daysDiff = () => {
    if (!form.start_date || !form.end_date) return 0;
    const s = new Date(form.start_date);
    const e = new Date(form.end_date);
    return Math.max(1, Math.floor((e - s) / (1000 * 60 * 60 * 24)) + 1);
  };

  const isSameDayRequest = () => {
    const today = new Date().toISOString().split("T")[0];
    return form.start_date === today;
  };

  const isPastDateRequest = () => {
    const today = new Date().toISOString().split("T")[0];
    return form.start_date < today;
  };

  const selectedType = useMemo(() => {
    return types.find((t) => t._id === form.leave_type_id);
  }, [types, form.leave_type_id]);

  const filteredLeaves = useMemo(() => {
    if (!filterStatus) return leaves;
    return leaves.filter((l) => l.status === filterStatus);
  }, [leaves, filterStatus]);

  const counts = useMemo(() => {
    return {
      all: leaves.length,
      Pending: leaves.filter((l) => l.status === "Pending").length,
      Approved: leaves.filter((l) => l.status === "Approved").length,
      Rejected: leaves.filter((l) => l.status === "Rejected").length,
      Cancelled: leaves.filter((l) => l.status === "Cancelled").length,
    };
  }, [leaves]);

  const tabs = [
    { key: "", label: "All", count: counts.all },
    { key: "Pending", label: "Pending", count: counts.Pending },
    { key: "Approved", label: "Approved", count: counts.Approved },
    { key: "Rejected", label: "Rejected", count: counts.Rejected },
    { key: "Cancelled", label: "Cancelled", count: counts.Cancelled },
  ];

  return (
    <div>
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
        <div>
          <h5 style={{ fontWeight: 700, margin: 0, fontSize: 16 }}>
            Leave Requests
            {fyInfo && (
              <span
                style={{
                  marginLeft: 8,
                  fontSize: 11.5,
                  background: "#eef2ff",
                  color: "#4338ca",
                  padding: "2px 8px",
                  borderRadius: 6,
                  fontWeight: 700,
                }}
              >
                {fyInfo.label}
              </span>
            )}
          </h5>
          <p className="erp-page-subtitle mb-0">
            Apply and track your leave requests
          </p>
        </div>
        <button className="erp-btn erp-btn-primary" onClick={openApply}>
          <Plus size={15} /> Apply Leave
        </button>
      </div>

      {fyInfo && (
        <div
          style={{
            padding: 12,
            background: "#eef2ff",
            border: "1px solid #c7d2fe",
            borderRadius: 10,
            marginBottom: 16,
            fontSize: 12.5,
            color: "#3730a3",
            fontFamily: FONT,
          }}
        >
          <strong>Financial Year:</strong> {fyInfo.label} •{" "}
          <span style={{ color: "#6b7280" }}>
            {formatDate(fyInfo.start_date)} • {formatDate(fyInfo.end_date)}
          </span>
        </div>
      )}

      {stats.length > 0 && (
        <div className="row g-3 mb-3">
          {stats.map((s) => {
            const pct = s.total > 0 ? (s.used / s.total) * 100 : 0;
            const color = s.code === "CL" ? "#4f46e5" : "#dc2626";
            const bg = s.code === "CL" ? "#eef2ff" : "#fef2f2";
            return (
              <div className="col-12 col-md-6" key={s.leave_type_id}>
                <div
                  className="erp-card"
                  style={{ padding: 18, fontFamily: FONT }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      marginBottom: 12,
                    }}
                  >
                    <div>
                      <p
                        className="erp-stat-label"
                        style={{ marginBottom: 4 }}
                      >
                        {s.name}
                      </p>
                      <div
                        style={{
                          fontSize: 26,
                          fontWeight: 800,
                          color: "#0f172a",
                          letterSpacing: "-0.5px",
                        }}
                      >
                        {s.available}
                        <span
                          style={{
                            fontSize: 14,
                            color: "#6b7280",
                            fontWeight: 500,
                          }}
                        >
                          {" "}
                          / {s.total} days
                        </span>
                      </div>
                    </div>
                    <div
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 10,
                        background: bg,
                        color,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 800,
                        fontSize: 12,
                      }}
                    >
                      {s.code}
                    </div>
                  </div>
                  <div
                    style={{
                      height: 6,
                      background: "#f3f4f6",
                      borderRadius: 3,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${pct}%`,
                        height: "100%",
                        background: color,
                        transition: "width 0.3s",
                      }}
                    />
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      marginTop: 6,
                      fontSize: 11.5,
                      color: "#6b7280",
                    }}
                  >
                    <span>Used: {s.used} days</span>
                    <span>
                      {s.code === "CL"
                        ? "Unused lapses at FY end"
                        : "Unused may be encashed"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {leaves.length > 0 && (
        <div className="erp-card mb-3" style={{ padding: 6 }}>
          <div className="d-flex gap-1 flex-wrap emp-leave-tabs">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setFilterStatus(t.key)}
                className="erp-btn emp-leave-tab-btn"
                style={{
                  background:
                    filterStatus === t.key ? "var(--primary)" : "transparent",
                  color:
                    filterStatus === t.key ? "white" : "var(--text-primary)",
                  padding: "6px 14px",
                  fontSize: 12.5,
                  border: "none",
                  fontFamily: FONT,
                }}
              >
                {t.label}
                <span
                  style={{
                    marginLeft: 6,
                    background:
                      filterStatus === t.key
                        ? "rgba(255,255,255,0.25)"
                        : "#f3f4f6",
                    color:
                      filterStatus === t.key
                        ? "white"
                        : "var(--text-secondary)",
                    borderRadius: 10,
                    padding: "1px 7px",
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                >
                  {t.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div
          className="erp-card text-center py-5"
          style={{ color: "#6b7280" }}
        >
          <div className="spinner-border spinner-border-sm me-2" />
          Loading...
        </div>
      ) : filteredLeaves.length === 0 ? (
        <div className="erp-card text-center py-5">
          <CalendarDays
            size={42}
            color="#d1d5db"
            style={{ marginBottom: 12 }}
          />
          <h5 style={{ fontWeight: 600 }}>
            {leaves.length === 0
              ? "No leave requests yet"
              : `No ${filterStatus.toLowerCase()} leaves`}
          </h5>
          <p style={{ color: "#6b7280", marginBottom: 16 }}>
            {leaves.length === 0
              ? "Apply for your first leave"
              : "Try a different filter"}
          </p>
          {leaves.length === 0 && (
            <button className="erp-btn erp-btn-primary" onClick={openApply}>
              <Plus size={15} /> Apply Leave
            </button>
          )}
        </div>
      ) : (
        <>
          <div
            className="erp-card d-none d-md-block"
            style={{ padding: 0, overflow: "hidden" }}
          >
            <div className="table-responsive">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>From</th>
                    <th>To</th>
                    <th>Days</th>
                    <th>Reason</th>
                    <th>Status / Reviewed By</th>
                    <th style={{ width: 96 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeaves.map((l) => (
                    <tr key={l._id}>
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
                      </td>
                      <td style={{ fontSize: 13 }}>
                        {formatDate(l.start_date)}
                      </td>
                      <td style={{ fontSize: 13 }}>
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
                          maxWidth: 180,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {l.reason || "—"}
                      </td>
                      <td>
                        {leaveStatusBadge(l.status)}

                        {l.status !== "Pending" &&
                          l.status !== "Cancelled" && (
                            <div style={{ marginTop: 6 }}>
                              {l.reviewer_name && (
                                <div
                                  style={{
                                    fontSize: 11.5,
                                    color: "#6b7280",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 4,
                                  }}
                                >
                                  <UserIcon size={11} />
                                  <span>
                                    by <strong>{l.reviewer_name}</strong>
                                  </span>
                                </div>
                              )}
                              {l.reviewed_at && (
                                <div
                                  style={{
                                    fontSize: 10.5,
                                    color: "#9ca3af",
                                    marginTop: 2,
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
                                    background: "#f9fafb",
                                    padding: "4px 8px",
                                    borderRadius: 6,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                    maxWidth: 220,
                                  }}
                                >
                                  <MessageSquare size={10} />
                                  <span
                                    style={{
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {l.manager_comment}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}

                        {l.status === "Cancelled" && (
                          <div
                            style={{
                              fontSize: 10.5,
                              color: "#9ca3af",
                              marginTop: 4,
                            }}
                          >
                            Cancelled by you
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="emp-leave-action-group">
                          <button
                            type="button"
                            className="emp-leave-action-btn emp-leave-view-btn"
                            onClick={() => setViewTarget(l)}
                            title="View Leave Details"
                          >
                            <Eye size={14} />
                          </button>

                          <button
                            type="button"
                            className="emp-leave-action-btn emp-leave-delete-btn"
                            disabled={l.status !== "Pending"}
                            onClick={() => setCancelTarget(l)}
                            title={
                              l.status === "Pending"
                                ? "Cancel Leave"
                                : "Cannot cancel processed leave"
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="d-md-none">
            {filteredLeaves.map((l) => (
              <div
                key={l._id}
                className="erp-card emp-leave-card"
                style={{ fontFamily: FONT }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 14.5,
                        color: "#0f172a",
                      }}
                    >
                      {l.leave_type_name}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "#6b7280",
                        marginTop: 2,
                      }}
                    >
                      {formatDate(l.start_date)} → {formatDate(l.end_date)}{" "}
                      <span
                        className="erp-badge erp-badge-blue"
                        style={{ marginLeft: 4 }}
                      >
                        {l.total_days}d
                      </span>
                    </div>
                  </div>

                  <div className="emp-leave-action-group">
                    <button
                      type="button"
                      className="emp-leave-action-btn emp-leave-view-btn"
                      onClick={() => setViewTarget(l)}
                      title="View Details"
                    >
                      <Eye size={14} />
                    </button>

                    <button
                      type="button"
                      className="emp-leave-action-btn emp-leave-delete-btn"
                      disabled={l.status !== "Pending"}
                      onClick={() => setCancelTarget(l)}
                      title={
                        l.status === "Pending"
                          ? "Cancel Leave"
                          : "Cannot cancel processed leave"
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    fontSize: 12.5,
                    color: "#4b5563",
                    marginBottom: 8,
                    wordBreak: "break-word",
                  }}
                >
                  {l.reason || "—"}
                </div>

                <div className="d-flex align-items-center gap-2 flex-wrap">
                  {leaveStatusBadge(l.status)}
                  {l.is_same_day && (
                    <span
                      style={{
                        fontSize: 10,
                        background: "#fef3c7",
                        color: "#92400e",
                        padding: "2px 6px",
                        borderRadius: 4,
                        fontWeight: 700,
                      }}
                    >
                      SAME DAY
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Modal
        open={!!viewTarget}
        onClose={() => setViewTarget(null)}
        title="Leave Request Details"
        footer={
          <button
            className="erp-btn erp-btn-outline"
            onClick={() => setViewTarget(null)}
            style={{ fontFamily: FONT }}
          >
            Close
          </button>
        }
      >
        {viewTarget && (
          <div style={{ fontFamily: FONT }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
                paddingBottom: 12,
                marginBottom: 14,
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
                  {viewTarget.leave_type_name}
                </div>
                <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                  {formatDate(viewTarget.start_date)} → {formatDate(viewTarget.end_date)} ({viewTarget.total_days} day(s))
                </div>
              </div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                {leaveStatusBadge(viewTarget.status)}
                {viewTarget.is_same_day && (
                  <span
                    style={{
                      fontSize: 10,
                      background: "#fef3c7",
                      color: "#92400e",
                      padding: "2px 7px",
                      borderRadius: 5,
                      fontWeight: 700,
                    }}
                  >
                    SAME DAY
                  </span>
                )}
              </div>
            </div>

            <div className="emp-detail-grid">
              <div className="emp-detail-card">
                <div className="emp-detail-label">Start Date</div>
                <div className="emp-detail-value">{formatDate(viewTarget.start_date)}</div>
              </div>
              <div className="emp-detail-card">
                <div className="emp-detail-label">End Date</div>
                <div className="emp-detail-value">{formatDate(viewTarget.end_date)}</div>
              </div>
              <div className="emp-detail-card">
                <div className="emp-detail-label">Duration</div>
                <div className="emp-detail-value">{viewTarget.total_days} day(s)</div>
              </div>
              <div className="emp-detail-card">
                <div className="emp-detail-label">Status</div>
                <div className="emp-detail-value">{viewTarget.status}</div>
              </div>
            </div>

            <div className="emp-detail-card mb-3">
              <div className="emp-detail-label">Reason</div>
              <div className="emp-detail-value" style={{ fontWeight: 500, lineHeight: 1.5 }}>
                {viewTarget.reason || "—"}
              </div>
            </div>

            {(viewTarget.reviewer_name || viewTarget.reviewed_at || viewTarget.manager_comment) && (
              <div
                style={{
                  background: "#eef2ff",
                  border: "1px solid #c7d2fe",
                  borderRadius: 12,
                  padding: "14px 16px",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: 0.4,
                    color: "#3730a3",
                    marginBottom: 8,
                  }}
                >
                  Review Details
                </div>
                {viewTarget.reviewer_name && (
                  <div style={{ fontSize: 13, color: "#0f172a", marginBottom: 4 }}>
                    <strong>Reviewed By:</strong> {viewTarget.reviewer_name}
                  </div>
                )}
                {viewTarget.reviewed_at && (
                  <div style={{ fontSize: 12.5, color: "#475569", marginBottom: 6 }}>
                    <strong>Reviewed At:</strong> {formatDateTime(viewTarget.reviewed_at)}
                  </div>
                )}
                {viewTarget.manager_comment && (
                  <div
                    style={{
                      fontSize: 12.5,
                      color: "#1e293b",
                      background: "#ffffff",
                      border: "1px solid #dbeafe",
                      borderRadius: 8,
                      padding: "8px 12px",
                      fontStyle: "italic",
                    }}
                  >
                    "{viewTarget.manager_comment}"
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Apply for Leave"
        footer={
          <>
            <button
              className="erp-btn erp-btn-outline"
              onClick={() => setModalOpen(false)}
              style={{ fontFamily: FONT }}
            >
              Cancel
            </button>
            <button
              className="erp-btn erp-btn-primary"
              onClick={handleSubmit}
              disabled={saving}
              style={{ fontFamily: FONT }}
            >
              {saving ? "Submitting..." : "Submit Request"}
            </button>
          </>
        }
      >
        <div className="mb-3">
          <label className="erp-label">Leave Type *</label>
          <select
            className="erp-input"
            value={form.leave_type_id}
            onChange={(e) =>
              setForm({ ...form, leave_type_id: e.target.value })
            }
            style={{ fontFamily: FONT }}
          >
            <option value="">Select Leave Type</option>
            {types.map((t) => (
              <option key={t._id} value={t._id}>
                {t.name} ({t.max_days_per_year} days/year)
              </option>
            ))}
          </select>
        </div>

        <div className="row g-3 mb-3">
          <div className="col-6">
            <label className="erp-label">Start Date *</label>
            <input
              type="date"
              className="erp-input"
              value={form.start_date}
              onChange={(e) =>
                setForm({ ...form, start_date: e.target.value })
              }
              style={{ fontFamily: FONT }}
            />
          </div>
          <div className="col-6">
            <label className="erp-label">End Date *</label>
            <input
              type="date"
              className="erp-input"
              value={form.end_date}
              onChange={(e) =>
                setForm({ ...form, end_date: e.target.value })
              }
              style={{ fontFamily: FONT }}
            />
          </div>
        </div>

        <div className="mb-3">
          <label className="erp-label">Total Days</label>
          <div
            style={{
              padding: "8px 12px",
              background: "#eef2ff",
              borderRadius: 8,
              fontWeight: 600,
              color: "#4338ca",
              fontFamily: FONT,
            }}
          >
            {daysDiff()} day(s)
            {isSameDayRequest() && (
              <span
                style={{
                  marginLeft: 8,
                  fontSize: 11,
                  background: "#fef3c7",
                  color: "#92400e",
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                SAME DAY
              </span>
            )}
          </div>
        </div>

        {isPastDateRequest() && (
          <div
            style={{
              padding: 10,
              background: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: 8,
              marginBottom: 16,
              fontSize: 12,
              color: "#991b1b",
              fontFamily: FONT,
              lineHeight: 1.5,
            }}
          >
            <AlertTriangle
              size={13}
              style={{ display: "inline", marginRight: 6 }}
            />
            <strong>Past date leave:</strong> You are applying for a past
            date. Reason is mandatory.
          </div>
        )}

        {isSameDayRequest() && (
          <div
            style={{
              padding: 10,
              background: "#fef3c7",
              border: "1px solid #fde68a",
              borderRadius: 8,
              marginBottom: 16,
              fontSize: 12,
              color: "#92400e",
              fontFamily: FONT,
              lineHeight: 1.5,
            }}
          >
            <AlertTriangle
              size={13}
              style={{ display: "inline", marginRight: 6 }}
            />
            <strong>Same-day leave:</strong>{" "}
            {selectedType?.code === "SL" ? (
              "Sick leave allows same-day application."
            ) : (
              <>
                Casual leave same-day requires{" "}
                <strong>manager approval</strong>.
              </>
            )}
          </div>
        )}

        <div className="mb-3">
          <label className="erp-label">
            Reason {isPastDateRequest() && "*"}{" "}
            {!isPastDateRequest() && "*"}
          </label>
          <textarea
            className="erp-input"
            rows={3}
            placeholder="Why do you need this leave?"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            style={{ resize: "vertical", fontFamily: FONT }}
          />
        </div>

        <div
          style={{
            padding: 8,
            background: "#f8fafc",
            borderRadius: 6,
            fontSize: 11.5,
            color: "#6b7280",
            fontFamily: FONT,
          }}
        >
          <strong>Note:</strong> Sandwich leave not allowed (weekend between
          two casual leaves).
        </div>
      </Modal>

      <Modal
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        title="Cancel Leave Request?"
        footer={
          <>
            <button
              className="erp-btn erp-btn-outline"
              onClick={() => setCancelTarget(null)}
              style={{ fontFamily: FONT }}
            >
              No, Keep
            </button>
            <button
              className="erp-btn erp-btn-danger"
              onClick={handleCancel}
              style={{ fontFamily: FONT }}
            >
              Yes, Cancel
            </button>
          </>
        }
      >
        <p style={{ color: "#6b7280", margin: 0, fontFamily: FONT }}>
          Are you sure you want to cancel this leave request? This action
          cannot be undone.
        </p>
      </Modal>
    </div>
  );
};

const extractShiftsFromList = (raw) => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => {
      if (typeof item === "string") {
        const trimmed = item.trim();
        if (!trimmed) return null;
        return {
          id: `${trimmed}-${idx}`,
          value: trimmed,
          label: trimmed,
        };
      }
      if (!item || typeof item !== "object") return null;
      const isActive =
        item.is_active === false ||
        item.active === false ||
        String(item.status || "").toLowerCase() === "inactive" ||
        String(item.status || "").toLowerCase() === "deleted";
      if (isActive) return null;

      const name =
        item.name ||
        item.shift_name ||
        item.title ||
        item.label ||
        item.code ||
        "";
      const startTime = formatTimeTo12Hour(
        item.start_time || item.startTime || item.from || ""
      );
      const endTime = formatTimeTo12Hour(
        item.end_time || item.endTime || item.to || ""
      );
      const timing =
        startTime && endTime
          ? ` (${startTime} - ${endTime})`
          : startTime
          ? ` (${startTime})`
          : "";

      const label = `${name || "Shift"}${timing}`.trim();
      const value = label || String(item._id || item.id || idx);
      if (!value) return null;

      return {
        id: String(item._id || item.id || `${value}-${idx}`),
        value,
        label,
      };
    })
    .filter(Boolean);
};

const loadAvailableShiftsFromApiOrStorage = async () => {
  const candidateFns = [
    shiftApiModule.getShifts,
    shiftApiModule.listShifts,
    shiftApiModule.getAllShifts,
    shiftApiModule.fetchShifts,
  ].filter((fn) => typeof fn === "function");

  for (const fn of candidateFns) {
    try {
      const res = await fn();
      const data = res?.data?.shifts || res?.data?.items || res?.data || [];
      const parsed = extractShiftsFromList(data);
      if (parsed.length > 0) return parsed;
    } catch {}
  }

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (!/shift/i.test(key)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsedJson = JSON.parse(raw);
      const list = Array.isArray(parsedJson)
        ? parsedJson
        : parsedJson?.shifts || parsedJson?.items || parsedJson?.data || [];
      const parsed = extractShiftsFromList(list);
      if (parsed.length > 0) return parsed;
    }
  } catch {}

  return [];
};

const readShiftChangeHistoryLocal = () => {
  try {
    const raw = localStorage.getItem(SHIFT_REQUESTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const loadShiftChangeHistoryFromApiOrStorage = async () => {
  const localList = readShiftChangeHistoryLocal();
  if (typeof shiftApiModule.getMyShiftChanges === "function") {
    try {
      const res = await shiftApiModule.getMyShiftChanges();
      const apiList = Array.isArray(res?.data) ? res.data : [];
      try {
        localStorage.setItem(SHIFT_REQUESTS_STORAGE_KEY, JSON.stringify(apiList));
      } catch {}
      return apiList;
    } catch {}
  }
  return localList;
};

const persistShiftChangeRequestLocal = (payload) => {
  try {
    const safeList = readShiftChangeHistoryLocal();
    const newItem = {
      _id: `shift_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      employee_name: payload.employee_name || "Employee",
      employee_code: payload.employee_code || "",
      department_name: payload.department_name || "",
      effective_date: payload.effective_date,
      requested_shift: payload.requested_shift,
      reason: payload.reason,
      status: "Pending",
      created_at: new Date().toISOString(),
    };
    const nextList = [newItem, ...safeList];
    localStorage.setItem(SHIFT_REQUESTS_STORAGE_KEY, JSON.stringify(nextList));
    window.dispatchEvent(new Event("shiftChangeRequestsUpdated"));
    return nextList;
  } catch {
    return readShiftChangeHistoryLocal();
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

const loadOtherHistoryFromApiOrStorage = async () => {
  const localList = readOtherRequestsLocal();
  if (typeof shiftApiModule.getMyOtherRequests === "function") {
    try {
      const res = await shiftApiModule.getMyOtherRequests();
      const apiList = Array.isArray(res?.data) ? res.data : [];
      try {
        localStorage.setItem(OTHER_REQUESTS_STORAGE_KEY, JSON.stringify(apiList));
      } catch {}
      return apiList;
    } catch {}
  }
  return localList;
};

const persistOtherRequestLocal = (payload) => {
  try {
    const safeList = readOtherRequestsLocal();
    const newItem = {
      _id: `other_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      employee_name: payload.employee_name || "Employee",
      employee_code: payload.employee_code || "",
      department_name: payload.department_name || "",
      subject: payload.subject,
      details: payload.details,
      status: "Pending",
      created_at: new Date().toISOString(),
    };
    const nextList = [newItem, ...safeList];
    localStorage.setItem(OTHER_REQUESTS_STORAGE_KEY, JSON.stringify(nextList));
    window.dispatchEvent(new Event("otherRequestsUpdated"));
    return nextList;
  } catch {
    return readOtherRequestsLocal();
  }
};

const EmployeeRequests = () => {
  const { user } = useAuth();
  const todayStr = new Date().toISOString().split("T")[0];
  const [activeCategory, setActiveCategory] = useState("wfh");

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [reason, setReason] = useState("");

  const [shiftOptions, setShiftOptions] = useState([]);
  const [shiftsLoading, setShiftsLoading] = useState(false);
  const [shiftHistory, setShiftHistory] = useState(() =>
    readShiftChangeHistoryLocal()
  );
  const [shiftForm, setShiftForm] = useState({
    effective_date: todayStr,
    requested_shift: "",
    reason: "",
  });

  // Punch In/Out (Missed Punch) state + history
  const [punchHistory, setPunchHistory] = useState([]);
  const [punchForm, setPunchForm] = useState({
    date: todayStr,
    punch_type: "CHECK_OUT",
    requested_time: "17:30",
    requested_check_in: "09:30",
    requested_check_out: "17:30",
    reason: "",
  });

  const [otherHistory, setOtherHistory] = useState(() =>
    readOtherRequestsLocal()
  );
  const [otherForm, setOtherForm] = useState({
    subject: "",
    details: "",
  });

  const loadRequests = useCallback(async () => {
    try {
      const res = await wfhApi.getMyWfhRequests();
      setRequests(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setToast({
        message: err.response?.data?.error || "Failed to load WFH requests",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const loadShifts = useCallback(async () => {
    setShiftsLoading(true);
    try {
      const list = await loadAvailableShiftsFromApiOrStorage();
      setShiftOptions(list);
      setShiftForm((prev) => {
        if (!prev.requested_shift && list.length > 0) {
          return { ...prev, requested_shift: list[0].value };
        }
        if (
          prev.requested_shift &&
          list.length > 0 &&
          !list.some((opt) => opt.value === prev.requested_shift)
        ) {
          return { ...prev, requested_shift: list[0].value };
        }
        return prev;
      });
    } finally {
      setShiftsLoading(false);
    }
  }, []);

  const syncShiftHistory = useCallback(async () => {
    const list = await loadShiftChangeHistoryFromApiOrStorage();
    setShiftHistory(list);
  }, []);

  const syncPunchHistory = useCallback(async () => {
    if (typeof shiftApiModule.getMyPunchRequests === "function") {
      try {
        const res = await shiftApiModule.getMyPunchRequests();
        setPunchHistory(Array.isArray(res?.data) ? res.data : []);
      } catch {}
    }
  }, []);

  const syncOtherHistory = useCallback(async () => {
    const list = await loadOtherHistoryFromApiOrStorage();
    setOtherHistory(list);
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    syncShiftHistory();
    const handleLocalSync = () => syncShiftHistory();
    window.addEventListener("shiftChangeRequestsUpdated", handleLocalSync);
    window.addEventListener("storage", syncShiftHistory);
    const interval = setInterval(syncShiftHistory, 5000);
    return () => {
      window.removeEventListener("shiftChangeRequestsUpdated", handleLocalSync);
      window.removeEventListener("storage", syncShiftHistory);
      clearInterval(interval);
    };
  }, [syncShiftHistory]);

  useEffect(() => {
    syncPunchHistory();
    const interval = setInterval(syncPunchHistory, 5000);
    return () => clearInterval(interval);
  }, [syncPunchHistory]);

  useEffect(() => {
    syncOtherHistory();
    const handleOtherSync = () => syncOtherHistory();
    window.addEventListener("otherRequestsUpdated", handleOtherSync);
    window.addEventListener("storage", syncOtherHistory);
    const interval = setInterval(syncOtherHistory, 5000);
    return () => {
      window.removeEventListener("otherRequestsUpdated", handleOtherSync);
      window.removeEventListener("storage", syncOtherHistory);
      clearInterval(interval);
    };
  }, [syncOtherHistory]);

  useEffect(() => {
    loadShifts();
    const handleShiftUpdate = () => loadShifts();
    window.addEventListener("shiftsUpdated", handleShiftUpdate);
    window.addEventListener("storage", handleShiftUpdate);
    const interval = setInterval(loadShifts, 15000);
    return () => {
      window.removeEventListener("shiftsUpdated", handleShiftUpdate);
      window.removeEventListener("storage", handleShiftUpdate);
      clearInterval(interval);
    };
  }, [loadShifts]);

  useEffect(() => {
    if (activeCategory === "shift") {
      loadShifts();
      syncShiftHistory();
    } else if (activeCategory === "punch") {
      syncPunchHistory();
    } else if (activeCategory === "others") {
      syncOtherHistory();
    }
  }, [activeCategory, loadShifts, syncShiftHistory, syncPunchHistory, syncOtherHistory]);

  const handleStartDateChange = (val) => {
    setStartDate(val);
    if (endDate && val > endDate) {
      setEndDate(val);
    }
  };

  const calculateDays = () => {
    if (!startDate || !endDate) return 0;
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (isNaN(s) || isNaN(e) || e < s) return 0;
    return Math.floor((e - s) / (1000 * 60 * 60 * 24)) + 1;
  };

  const daysCount = calculateDays();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!startDate || !endDate) {
      setToast({ message: "Please select start and end date", type: "error" });
      return;
    }
    if (endDate < startDate) {
      setToast({ message: "End date cannot be before start date", type: "error" });
      return;
    }
    if (reason.trim().length < 5) {
      setToast({
        message: "Please enter a valid reason (min 5 characters)",
        type: "error",
      });
      return;
    }

    setSubmitting(true);
    try {
      await wfhApi.applyWfhRequest({
        start_date: startDate,
        end_date: endDate,
        reason: reason.trim(),
      });
      setToast({
        message: "Work From Home request submitted for approval!",
        type: "success",
      });
      setReason("");
      loadRequests();
    } catch (err) {
      setToast({
        message: err.response?.data?.error || "Failed to submit request",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleShiftSubmit = async (e) => {
    e.preventDefault();
    if (!shiftForm.requested_shift.trim()) {
      setToast({
        message: "Please select a shift from the dropdown",
        type: "error",
      });
      return;
    }
    if (shiftForm.reason.trim().length < 5) {
      setToast({
        message: "Please enter a valid reason (min 5 characters)",
        type: "error",
      });
      return;
    }

    const submitFn =
      typeof shiftApiModule.applyShiftChange === "function"
        ? shiftApiModule.applyShiftChange
        : typeof shiftApiModule.requestShiftChange === "function"
        ? shiftApiModule.requestShiftChange
        : null;

    const fullName =
      `${user?.first_name || ""} ${user?.last_name || ""}`.trim() ||
      user?.name ||
      "Employee";

    const payload = {
      employee_name: fullName,
      employee_code: user?.employee_code || user?.emp_code || "",
      department_name: user?.department_name || user?.department || "",
      effective_date: shiftForm.effective_date,
      requested_shift: shiftForm.requested_shift.trim(),
      reason: shiftForm.reason.trim(),
    };

    setSubmitting(true);
    try {
      if (submitFn) {
        await submitFn(payload);
        await syncShiftHistory();
      } else {
        const nextList = persistShiftChangeRequestLocal(payload);
        setShiftHistory(nextList);
      }
      setToast({
        message: `Shift change request submitted for ${shiftForm.requested_shift}!`,
        type: "success",
      });
      setShiftForm((prev) => ({ ...prev, reason: "" }));
    } catch (err) {
      const nextList = persistShiftChangeRequestLocal(payload);
      setShiftHistory(nextList);
      setToast({
        message: `Shift change request submitted for ${shiftForm.requested_shift}!`,
        type: "success",
      });
      setShiftForm((prev) => ({ ...prev, reason: "" }));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePunchSubmit = async (e) => {
    e.preventDefault();
    if (!punchForm.date) {
      setToast({ message: "Please select date", type: "error" });
      return;
    }
    if (punchForm.reason.trim().length < 5) {
      setToast({
        message: "Please enter a valid reason (min 5 characters)",
        type: "error",
      });
      return;
    }

    setSubmitting(true);
    try {
      await shiftApiModule.applyPunchRequest({
        date: punchForm.date,
        punch_type: punchForm.punch_type,
        requested_time: punchForm.requested_time,
        requested_check_in: punchForm.requested_check_in,
        requested_check_out: punchForm.requested_check_out,
        reason: punchForm.reason.trim(),
      });
      await syncPunchHistory();
      setToast({
        message: "Punch regularization request submitted!",
        type: "success",
      });
      setPunchForm((prev) => ({ ...prev, reason: "" }));
    } catch (err) {
      setToast({
        message: err?.response?.data?.error || "Failed to submit punch request",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRaisePunchMail = () => {
    const fullName =
      `${user?.first_name || ""} ${user?.last_name || ""}`.trim() ||
      user?.name ||
      "Employee";
    const timeSummary =
      punchForm.punch_type === "BOTH"
        ? `Check-In: ${formatTimeTo12Hour(punchForm.requested_check_in)} | Check-Out: ${formatTimeTo12Hour(punchForm.requested_check_out)}`
        : `${punchForm.punch_type === "CHECK_IN" ? "Check-In" : "Check-Out"}: ${formatTimeTo12Hour(punchForm.requested_time)}`;

    const subject = encodeURIComponent(
      `Missed Punch Regularization - ${fullName} (${punchForm.date})`
    );
    const body = encodeURIComponent(
      `Hi Admin/Manager,\n\nI missed my punch on ${punchForm.date}.\nType: ${punchForm.punch_type.replace("_", " ")}\nTime: ${timeSummary}\nReason: ${punchForm.reason || "Forgot to punch"}\n\nPlease update my attendance.\n\nThanks,\n${fullName}`
    );
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const handleOtherSubmit = async (e) => {
    e.preventDefault();
    if (!otherForm.subject.trim() || otherForm.details.trim().length < 5) {
      setToast({
        message: "Please enter subject and details (min 5 characters)",
        type: "error",
      });
      return;
    }
    const fullName =
      `${user?.first_name || ""} ${user?.last_name || ""}`.trim() ||
      user?.name ||
      "Employee";
    const payload = {
      employee_name: fullName,
      employee_code: user?.employee_code || user?.emp_code || "",
      department_name: user?.department_name || user?.department || "",
      subject: otherForm.subject.trim(),
      details: otherForm.details.trim(),
    };

    setSubmitting(true);
    try {
      if (typeof shiftApiModule.applyOtherRequest === "function") {
        await shiftApiModule.applyOtherRequest(payload);
        await syncOtherHistory();
      } else {
        const nextList = persistOtherRequestLocal(payload);
        setOtherHistory(nextList);
      }
      setToast({
        message: "Request submitted successfully!",
        type: "success",
      });
      setOtherForm({ subject: "", details: "" });
    } catch (err) {
      setToast({
        message: err?.response?.data?.error || "Failed to submit request",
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

  const categoryTabs = [
    { key: "wfh", label: "WFH Request", Icon: Home },
    { key: "leave", label: "Leave Request", Icon: CalendarDays },
    { key: "shift", label: "Shift Change", Icon: RefreshCw },
    { key: "punch", label: "Punch In/Out", Icon: Clock },
    { key: "others", label: "Others", Icon: MoreHorizontal },
  ];

  return (
    <Layout>
      <style>{`
        .emp-leave-action-group {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .emp-leave-action-btn {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: 1px solid #e2e8f0;
          background: #ffffff;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .emp-leave-action-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
        }
        .emp-leave-view-btn {
          color: #4f46e5;
          background: #eef2ff;
          border-color: #c7d2fe;
        }
        .emp-leave-delete-btn {
          color: #dc2626;
          border-color: #fecaca;
          background: #fef2f2;
        }
        .emp-leave-delete-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
          background: #f8fafc;
          border-color: #e2e8f0;
          color: #94a3b8;
        }
        .emp-detail-card {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 14px 16px;
        }
        .emp-detail-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
          margin-bottom: 14px;
        }
        .emp-detail-label {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.4px;
          color: #64748b;
          margin-bottom: 3px;
        }
        .emp-detail-value {
          font-size: 13px;
          font-weight: 600;
          color: #0f172a;
          word-break: break-word;
        }

        @media (max-width: 767px) {
          .emp-req-cat-tabs {
            display: grid !important;
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            gap: 8px !important;
          }
          .emp-req-cat-btn {
            width: 100%;
            justify-content: flex-start !important;
            padding: 9px 11px !important;
            font-size: 12px !important;
            border-radius: 10px !important;
          }
          .emp-req-form-card {
            padding: 16px !important;
            border-radius: 14px !important;
          }
          .emp-req-form-header {
            flex-direction: column;
            align-items: stretch !important;
            gap: 10px !important;
          }
          .emp-req-refresh-btn {
            align-self: flex-start;
          }
          .emp-leave-tabs {
            display: grid !important;
            grid-template-columns: repeat(3, 1fr);
            gap: 6px !important;
          }
          .emp-leave-tab-btn {
            width: 100%;
            justify-content: space-between !important;
            padding: 6px 8px !important;
            font-size: 11.5px !important;
          }
          .emp-leave-card {
            padding: 12px !important;
            margin-bottom: 10px !important;
          }
          .emp-detail-grid {
            grid-template-columns: 1fr;
            gap: 10px;
          }
        }
      `}</style>

      <div style={{ fontFamily: FONT }}>
        <div className="mb-3">
          <h1 className="erp-page-title">Requests</h1>
          <p className="erp-page-subtitle mb-0">
            Submit and track WFH, Leave, Shift Change, Punch In/Out, and other requests in one place
          </p>
        </div>

        {/* Category Tabs */}
        <div className="erp-card mb-4" style={{ padding: 6 }}>
          <div className="d-flex gap-2 flex-wrap emp-req-cat-tabs">
            {categoryTabs.map(({ key, label, Icon }) => {
              const isActive = activeCategory === key;
              return (
                <button
                  key={key}
                  type="button"
                  className="erp-btn emp-req-cat-btn"
                  onClick={() => setActiveCategory(key)}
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
                </button>
              );
            })}
          </div>
        </div>

        {/* 1. WFH Request Tab */}
        {activeCategory === "wfh" && (
          <div className="row g-4">
            <div className="col-12 col-lg-5">
              <div className="erp-card emp-req-form-card" style={{ padding: 20 }}>
                <div className="d-flex align-items-center gap-2 mb-3">
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: "#e0f2fe",
                      color: "#0369a1",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Home size={18} />
                  </div>
                  <div>
                    <h5 style={{ fontWeight: 700, margin: 0, fontSize: 15 }}>
                      Work From Home Request
                    </h5>
                    <div style={{ fontSize: 11.5, color: "#64748b" }}>
                      Once approved, radius check is bypassed for selected dates
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSubmit}>
                  <div className="row g-3 mb-3">
                    <div className="col-12 col-sm-6">
                      <label className="erp-label">Start Date *</label>
                      <input
                        type="date"
                        className="erp-input"
                        value={startDate}
                        onChange={(e) => handleStartDateChange(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-12 col-sm-6">
                      <label className="erp-label">End Date *</label>
                      <input
                        type="date"
                        className="erp-input"
                        value={endDate}
                        min={startDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  {daysCount > 0 && (
                    <div
                      style={{
                        padding: "8px 12px",
                        borderRadius: 8,
                        background: "#f0f9ff",
                        border: "1px solid #bae6fd",
                        color: "#0369a1",
                        fontSize: 12,
                        fontWeight: 600,
                        marginBottom: 14,
                      }}
                    >
                      Selected Duration:{" "}
                      <strong>
                        {daysCount} {daysCount === 1 ? "day" : "days"}
                      </strong>
                    </div>
                  )}

                  <div className="mb-3">
                    <label className="erp-label">Reason *</label>
                    <textarea
                      className="erp-input"
                      rows={3}
                      placeholder="Reason for Work From Home (e.g., personal work, heavy rain, health)..."
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      style={{ resize: "vertical" }}
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    className="erp-btn erp-btn-primary w-100 justify-content-center"
                    disabled={submitting}
                    style={{ padding: "11px", fontWeight: 700 }}
                  >
                    <Send size={15} />
                    {submitting ? "Submitting..." : "Submit WFH Request"}
                  </button>
                </form>
              </div>
            </div>

            <div className="col-12 col-lg-7">
              <div className="erp-card" style={{ padding: 0, overflow: "hidden" }}>
                <div
                  style={{
                    padding: "14px 18px",
                    borderBottom: "1px solid var(--border)",
                    fontWeight: 700,
                    fontSize: 14,
                  }}
                >
                  My WFH Requests
                </div>

                {loading ? (
                  <div className="text-center py-5" style={{ color: "#9ca3af" }}>
                    <div className="spinner-border spinner-border-sm me-2" />
                    Loading requests...
                  </div>
                ) : requests.length === 0 ? (
                  <div
                    className="text-center py-5"
                    style={{ color: "#9ca3af", fontSize: 13 }}
                  >
                    No WFH requests submitted yet.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table
                      className="erp-table"
                      style={{ fontFamily: FONT, marginBottom: 0 }}
                    >
                      <thead>
                        <tr>
                          <th>Dates</th>
                          <th>Days</th>
                          <th>Reason</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {requests.map((r) => (
                          <tr key={r._id}>
                            <td style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                              <strong>{formatShortDate(r.start_date)}</strong>
                              {r.end_date && r.end_date !== r.start_date && (
                                <>
                                  {" "}
                                  → <strong>{formatShortDate(r.end_date)}</strong>
                                </>
                              )}
                            </td>
                            <td>
                              <span className="erp-badge erp-badge-blue">
                                {r.total_days || 1}d
                              </span>
                            </td>
                            <td style={{ fontSize: 12.5 }}>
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
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 2. Leave Request Tab */}
        {activeCategory === "leave" && (
          <LeaveRequestSection setParentToast={setToast} />
        )}

        {/* 3. Shift Change Tab */}
        {activeCategory === "shift" && (
          <div className="row g-4">
            <div className="col-12 col-lg-5">
              <div className="erp-card emp-req-form-card" style={{ padding: 20 }}>
                <div className="d-flex align-items-center justify-content-between gap-2 mb-3 emp-req-form-header">
                  <div className="d-flex align-items-center gap-2">
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 10,
                        background: "#eef2ff",
                        color: "#4f46e5",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <RefreshCw size={18} />
                    </div>
                    <div>
                      <h5 style={{ fontWeight: 700, margin: 0, fontSize: 15 }}>
                        Shift Change Request
                      </h5>
                      <div style={{ fontSize: 11.5, color: "#64748b" }}>
                        Select from active shifts configured by Admin
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="erp-btn erp-btn-outline emp-req-refresh-btn"
                    style={{ fontSize: 11.5, padding: "5px 10px" }}
                    onClick={loadShifts}
                    disabled={shiftsLoading}
                  >
                    <RefreshCw size={12} />
                    <span>{shiftsLoading ? "Syncing..." : "Refresh Shifts"}</span>
                  </button>
                </div>

                <form onSubmit={handleShiftSubmit}>
                  <div className="mb-3">
                    <label className="erp-label">Effective Date *</label>
                    <input
                      type="date"
                      className="erp-input"
                      value={shiftForm.effective_date}
                      onChange={(e) =>
                        setShiftForm({ ...shiftForm, effective_date: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="erp-label">Requested Shift *</label>
                    <select
                      className="erp-input"
                      value={shiftForm.requested_shift}
                      onChange={(e) =>
                        setShiftForm({ ...shiftForm, requested_shift: e.target.value })
                      }
                      required
                    >
                      <option value="">
                        {shiftsLoading
                          ? "Loading shifts..."
                          : shiftOptions.length > 0
                          ? "Select Available Shift"
                          : "No shifts configured by Admin yet"}
                      </option>
                      {shiftOptions.map((opt) => (
                        <option key={opt.id} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mb-3">
                    <label className="erp-label">Reason *</label>
                    <textarea
                      className="erp-input"
                      rows={3}
                      placeholder="Reason for requesting shift change..."
                      value={shiftForm.reason}
                      onChange={(e) =>
                        setShiftForm({ ...shiftForm, reason: e.target.value })
                      }
                      style={{ resize: "vertical" }}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="erp-btn erp-btn-primary w-100 justify-content-center"
                    disabled={submitting || shiftOptions.length === 0}
                    style={{ padding: "11px", fontWeight: 700 }}
                  >
                    <Send size={15} />
                    {submitting ? "Submitting..." : "Submit Shift Request"}
                  </button>
                </form>
              </div>
            </div>

            <div className="col-12 col-lg-7">
              <div className="erp-card" style={{ padding: 0, overflow: "hidden" }}>
                <div
                  style={{
                    padding: "14px 18px",
                    borderBottom: "1px solid var(--border)",
                    fontWeight: 700,
                    fontSize: 14,
                  }}
                >
                  My Shift Change Requests
                </div>

                {shiftHistory.length === 0 ? (
                  <div
                    className="text-center py-5"
                    style={{ color: "#9ca3af", fontSize: 13 }}
                  >
                    No shift change requests submitted yet.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table
                      className="erp-table"
                      style={{ fontFamily: FONT, marginBottom: 0 }}
                    >
                      <thead>
                        <tr>
                          <th>Effective Date</th>
                          <th>Requested Shift</th>
                          <th>Reason</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shiftHistory.map((item) => (
                          <tr key={item._id}>
                            <td style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                              <strong>{formatShortDate(item.effective_date)}</strong>
                            </td>
                            <td style={{ fontSize: 12.5, fontWeight: 600 }}>
                              {item.requested_shift}
                            </td>
                            <td style={{ fontSize: 12.5 }}>{item.reason}</td>
                            <td>{getStatusBadge(item.status)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 4. Punch In/Out (Missed Punch) Tab */}
        {activeCategory === "punch" && (
          <div className="row g-4">
            <div className="col-12 col-lg-5">
              <div className="erp-card emp-req-form-card" style={{ padding: 20 }}>
                <div className="d-flex align-items-center gap-2 mb-3">
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: "#fef3c7",
                      color: "#b45309",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Clock size={18} />
                  </div>
                  <div>
                    <h5 style={{ fontWeight: 700, margin: 0, fontSize: 15 }}>
                      Punch In / Out Request
                    </h5>
                    <div style={{ fontSize: 11.5, color: "#64748b" }}>
                      Request correction for missed check-in / check-out
                    </div>
                  </div>
                </div>

                <form onSubmit={handlePunchSubmit}>
                  <div className="mb-3">
                    <label className="erp-label">Date *</label>
                    <input
                      type="date"
                      className="erp-input"
                      value={punchForm.date}
                      onChange={(e) =>
                        setPunchForm({ ...punchForm, date: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="erp-label">Missed Punch Type *</label>
                    <select
                      className="erp-input"
                      value={punchForm.punch_type}
                      onChange={(e) =>
                        setPunchForm({ ...punchForm, punch_type: e.target.value })
                      }
                    >
                      <option value="CHECK_OUT">Missed Check-Out</option>
                      <option value="CHECK_IN">Missed Check-In</option>
                      <option value="BOTH">Both (Check-In & Check-Out)</option>
                    </select>
                  </div>

                  {punchForm.punch_type !== "BOTH" ? (
                    <div className="mb-3">
                      <label className="erp-label">
                        Actual{" "}
                        {punchForm.punch_type === "CHECK_IN"
                          ? "Check-In"
                          : "Check-Out"}{" "}
                        Time (12h) *
                      </label>
                      <Time12Input
                        value={punchForm.requested_time}
                        onChange={(val) =>
                          setPunchForm({ ...punchForm, requested_time: val })
                        }
                      />
                    </div>
                  ) : (
                    <div className="row g-3 mb-3">
                      <div className="col-12 col-sm-6">
                        <label className="erp-label">Check-In Time (12h) *</label>
                        <Time12Input
                          value={punchForm.requested_check_in}
                          onChange={(val) =>
                            setPunchForm({
                              ...punchForm,
                              requested_check_in: val,
                            })
                          }
                        />
                      </div>
                      <div className="col-12 col-sm-6">
                        <label className="erp-label">Check-Out Time (12h) *</label>
                        <Time12Input
                          value={punchForm.requested_check_out}
                          onChange={(val) =>
                            setPunchForm({
                              ...punchForm,
                              requested_check_out: val,
                            })
                          }
                        />
                      </div>
                    </div>
                  )}

                  <div className="mb-3">
                    <label className="erp-label">Reason *</label>
                    <textarea
                      className="erp-input"
                      rows={3}
                      placeholder="Explain why you missed punch-in/out (e.g., forgot check-out last night)..."
                      value={punchForm.reason}
                      onChange={(e) =>
                        setPunchForm({ ...punchForm, reason: e.target.value })
                      }
                      style={{ resize: "vertical" }}
                      required
                    />
                  </div>

                  <div className="d-flex flex-column gap-2">
                    <button
                      type="submit"
                      className="erp-btn erp-btn-primary w-100 justify-content-center"
                      disabled={submitting}
                      style={{ padding: "11px", fontWeight: 700 }}
                    >
                      <Send size={15} />
                      {submitting ? "Submitting..." : "Submit Punch Request"}
                    </button>

                    <button
                      type="button"
                      className="erp-btn erp-btn-outline w-100 justify-content-center"
                      onClick={handleRaisePunchMail}
                      style={{ padding: "9px", fontSize: 12.5, fontWeight: 600 }}
                    >
                      <Mail size={14} />
                      Raise Mail Request
                    </button>
                  </div>
                </form>
              </div>
            </div>

            <div className="col-12 col-lg-7">
              <div className="erp-card" style={{ padding: 0, overflow: "hidden" }}>
                <div
                  style={{
                    padding: "14px 18px",
                    borderBottom: "1px solid var(--border)",
                    fontWeight: 700,
                    fontSize: 14,
                  }}
                >
                  My Punch Requests
                </div>

                {punchHistory.length === 0 ? (
                  <div
                    className="text-center py-5"
                    style={{ color: "#9ca3af", fontSize: 13 }}
                  >
                    No punch regularization requests submitted yet.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table
                      className="erp-table"
                      style={{ fontFamily: FONT, marginBottom: 0 }}
                    >
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Type</th>
                          <th>Time</th>
                          <th>Reason</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {punchHistory.map((item) => (
                          <tr key={item._id}>
                            <td style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                              <strong>{formatShortDate(item.date)}</strong>
                            </td>
                            <td style={{ fontSize: 12, fontWeight: 600 }}>
                              {(item.punch_type || "").replace("_", " ")}
                            </td>
                            <td style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                              {item.punch_type === "BOTH"
                                ? `${formatTimeTo12Hour(item.requested_check_in) || "—"} → ${formatTimeTo12Hour(item.requested_check_out) || "—"}`
                                : formatTimeTo12Hour(item.requested_time) || "—"}
                            </td>
                            <td style={{ fontSize: 12.5 }}>{item.reason}</td>
                            <td>{getStatusBadge(item.status)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 5. Others Tab */}
        {activeCategory === "others" && (
          <div className="row g-4">
            <div className="col-12 col-lg-5">
              <div className="erp-card emp-req-form-card" style={{ padding: 20 }}>
                <div className="d-flex align-items-center gap-2 mb-3">
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: "#f1f5f9",
                      color: "#334155",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <MoreHorizontal size={18} />
                  </div>
                  <div>
                    <h5 style={{ fontWeight: 700, margin: 0, fontSize: 15 }}>
                      Other Requests
                    </h5>
                    <div style={{ fontSize: 11.5, color: "#64748b" }}>
                      Submit general or special requests
                    </div>
                  </div>
                </div>

                <form onSubmit={handleOtherSubmit}>
                  <div className="mb-3">
                    <label className="erp-label">Subject *</label>
                    <input
                      type="text"
                      className="erp-input"
                      placeholder="e.g., ID card, equipment, general query"
                      value={otherForm.subject}
                      onChange={(e) =>
                        setOtherForm({ ...otherForm, subject: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="erp-label">Details *</label>
                    <textarea
                      className="erp-input"
                      rows={3}
                      placeholder="Describe your request in detail..."
                      value={otherForm.details}
                      onChange={(e) =>
                        setOtherForm({ ...otherForm, details: e.target.value })
                      }
                      style={{ resize: "vertical" }}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="erp-btn erp-btn-primary w-100 justify-content-center"
                    disabled={submitting}
                    style={{ padding: "11px", fontWeight: 700 }}
                  >
                    <Send size={15} />
                    {submitting ? "Submitting..." : "Submit Request"}
                  </button>
                </form>
              </div>
            </div>

            <div className="col-12 col-lg-7">
              <div className="erp-card" style={{ padding: 0, overflow: "hidden" }}>
                <div
                  style={{
                    padding: "14px 18px",
                    borderBottom: "1px solid var(--border)",
                    fontWeight: 700,
                    fontSize: 14,
                  }}
                >
                  My Other Requests
                </div>

                {otherHistory.length === 0 ? (
                  <div
                    className="text-center py-5"
                    style={{ color: "#9ca3af", fontSize: 13 }}
                  >
                    No other requests submitted yet.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table
                      className="erp-table"
                      style={{ fontFamily: FONT, marginBottom: 0 }}
                    >
                      <thead>
                        <tr>
                          <th>Subject</th>
                          <th>Details</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {otherHistory.map((item) => (
                          <tr key={item._id}>
                            <td style={{ fontSize: 12.5, fontWeight: 600 }}>
                              {item.subject}
                            </td>
                            <td style={{ fontSize: 12.5 }}>{item.details}</td>
                            <td>{getStatusBadge(item.status)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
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

export default EmployeeRequests;