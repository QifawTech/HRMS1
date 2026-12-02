import { useState, useEffect, useCallback } from "react";
import {
  FileText,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
  User,
  FolderOpen,
  Eye,
  Shield,
  Download,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Layout from "../../components/layout/Layout";
import Modal from "../../components/common/Modal";
import Toast from "../../components/common/Toast";
import * as api from "../../api/documentApi";
import { formatDateTime } from "../../utils/dateUtils";

const FONT = "'Calibri', 'Segoe UI', -apple-system, sans-serif";
const PAGE_SIZE = 6;

const formatSize = (b) => {
  if (!b) return "—";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
};

const categoryColors = {
  Resume: { bg: "#eef2ff", color: "#4338ca" },
  "ID Proof": { bg: "#fef3c7", color: "#92400e" },
  "Offer Letter": { bg: "#ecfdf5", color: "#065f46" },
  Certificate: { bg: "#dbeafe", color: "#1e40af" },
  "Joining Document": { bg: "#e0e7ff", color: "#3730a3" },
  "Personal Document": { bg: "#fce7f3", color: "#9f1239" },
  Other: { bg: "#f3f4f6", color: "#4b5563" },
};

const getCategoryStyle = (cat) =>
  categoryColors[cat] || { bg: "#f3f4f6", color: "#4b5563" };

const emptyForm = {
  doc_category: "",
  doc_name: "",
  description: "",
};

const EmployeeDocuments = () => {
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState({});
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterUploadedBy, setFilterUploadedBy] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloadingDoc, setDownloadingDoc] = useState(false);
  const [toast, setToast] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [viewDoc, setViewDoc] = useState(null);

  // ============================================
  // Load documents
  // ============================================
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, sRes] = await Promise.all([
        api.getMyDocuments(filterCategory, search, filterUploadedBy),
        api.getMyDocumentStats(),
      ]);
      setItems(Array.isArray(dRes.data) ? dRes.data : []);
      setStats(sRes.data || {});
      setCurrentPage(1);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [filterCategory, search, filterUploadedBy]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    api
      .getCategories()
      .then((res) => setCategories(res.data.employee || []))
      .catch(() => {});
  }, []);

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems = items.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  // ============================================
  // Handlers
  // ============================================
  const openAdd = () => {
    setForm(emptyForm);
    setFile(null);
    setModalOpen(true);
  };

  const handleFileChange = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      setToast({ message: "File too large (max 5MB)", type: "error" });
      return;
    }
    setFile(f);
  };

  const handleSubmit = async () => {
    if (!form.doc_category) {
      setToast({ message: "Select category", type: "error" });
      return;
    }
    if (!form.doc_name.trim()) {
      setToast({ message: "Document name is required", type: "error" });
      return;
    }
    if (!file) {
      setToast({ message: "Please select a file", type: "error" });
      return;
    }

    setSaving(true);
    try {
      setUploading(true);
      const uploadRes = await api.uploadFile(file);
      setUploading(false);

      await api.createMyDocument({
        doc_category: form.doc_category,
        doc_name: form.doc_name,
        description: form.description,
        ...uploadRes.data,
      });

      setToast({ message: "Document uploaded!", type: "success" });
      setModalOpen(false);
      load();
    } catch (err) {
      setToast({
        message: err.response?.data?.error || "Failed to upload",
        type: "error",
      });
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };

  const handleDownloadDocument = async (doc) => {
    if (!doc?.file_id) return;
    setDownloadingDoc(true);
    try {
      const url = api.documentFileUrl(doc.file_id);
      const token = localStorage.getItem("token");
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = doc.file_name || `${doc.doc_name || "document"}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error(err);
      setToast({ message: "Failed to download document", type: "error" });
    } finally {
      setDownloadingDoc(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await api.deleteMyDocument(confirmDelete._id);
      setToast({ message: "Document deleted", type: "success" });
      setConfirmDelete(null);
      load();
    } catch (err) {
      setToast({
        message: err.response?.data?.error || "Failed to delete",
        type: "error",
      });
    }
  };

  const clearFilters = () => {
    setSearch("");
    setFilterCategory("");
    setFilterUploadedBy("");
  };

  const hasFilters = search || filterCategory || filterUploadedBy;

  return (
    <Layout>
      <style>{`
        .emp-doc-pagination {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 14px;
          padding: 12px 16px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          flex-wrap: wrap;
          font-family: ${FONT};
        }
        .emp-doc-page-btns {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .emp-doc-page-btn {
          min-width: 34px;
          height: 34px;
          padding: 0 10px;
          border-radius: 8px;
          border: 1px solid #e2e8f0;
          background: #ffffff;
          color: #334155;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-family: ${FONT};
        }
        .emp-doc-page-btn.active {
          background: #4f46e5;
          border-color: #4f46e5;
          color: #ffffff;
        }
        .emp-doc-page-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .emp-doc-detail-box {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          padding: 14px 16px;
        }
        .emp-doc-detail-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }
        .emp-doc-detail-label {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.4px;
          color: #64748b;
          margin-bottom: 3px;
        }
        .emp-doc-detail-val {
          font-size: 13px;
          font-weight: 600;
          color: #0f172a;
          word-break: break-word;
        }

        @media (max-width: 767px) {
          .emp-doc-card {
            padding: 14px !important;
            margin-bottom: 10px !important;
          }
          .emp-doc-card-actions {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
          }
          .emp-doc-icon-btn {
            width: 32px;
            height: 32px;
            border-radius: 8px;
            border: 1px solid #e2e8f0;
            background: #ffffff;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
          }
          .emp-doc-pagination {
            justify-content: center;
            text-align: center;
            padding: 10px 12px;
          }
          .emp-doc-detail-grid {
            grid-template-columns: 1fr;
            gap: 10px;
          }
        }
      `}</style>

      <div style={{ fontFamily: FONT }}>
        {/* ============================================
            Header
            ============================================ */}
        <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-4">
          <div>
            <h1 className="erp-page-title">My Documents</h1>
            <p className="erp-page-subtitle mb-0">
              Your personal documents and records
            </p>
          </div>
          <button className="erp-btn erp-btn-primary" onClick={openAdd}>
            <Plus size={15} /> Upload Document
          </button>
        </div>

        {/* ============================================
            Stats
            ============================================ */}
        <div className="row g-3 mb-4">
          <div className="col-12 col-md-4">
            <div className="erp-card erp-stat-card">
              <div>
                <p className="erp-stat-label">Total Documents</p>
                <p className="erp-stat-value">{stats.total || 0}</p>
              </div>
              <div
                className="erp-stat-icon"
                style={{ background: "#eef2ff", color: "#4f46e5" }}
              >
                <FolderOpen size={20} />
              </div>
            </div>
          </div>
        </div>

        {/* ============================================
            Filters
            ============================================ */}
        <div className="erp-card mb-3" style={{ padding: 12 }}>
          <div className="row g-2 align-items-center">
            <div className="col-12 col-md-5">
              <div className="erp-input-wrapper">
                <Search size={16} className="erp-input-icon" />
                <input
                  className="erp-input"
                  placeholder="Search documents..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ fontFamily: FONT }}
                />
              </div>
            </div>
            <div className="col-6 col-md-3">
              <select
                className="erp-input"
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                style={{ fontFamily: FONT }}
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6 col-md-3">
              <select
                className="erp-input"
                value={filterUploadedBy}
                onChange={(e) => setFilterUploadedBy(e.target.value)}
                style={{ fontFamily: FONT }}
              >
                <option value="">All Documents</option>
                <option value="MANAGER">From Manager</option>
                <option value="EMPLOYEE">Uploaded by Me</option>
              </select>
            </div>
            <div className="col-12 col-md-1 text-end">
              {hasFilters && (
                <button
                  className="erp-btn erp-btn-outline w-100"
                  onClick={clearFilters}
                  title="Clear filters"
                  style={{
                    padding: "8px",
                    fontFamily: FONT,
                    justifyContent: "center",
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ============================================
            Table & Mobile Cards
            ============================================ */}
        {loading ? (
          <div
            className="erp-card text-center py-5"
            style={{ color: "#6b7280", fontFamily: FONT }}
          >
            <div className="spinner-border spinner-border-sm me-2" />
            Loading documents...
          </div>
        ) : items.length === 0 ? (
          <div className="erp-card text-center py-5">
            <FolderOpen
              size={42}
              color="#d1d5db"
              style={{ marginBottom: 12 }}
            />
            <h5 style={{ fontWeight: 600, fontFamily: FONT }}>
              {hasFilters
                ? "No documents match your filters"
                : "No documents yet"}
            </h5>
            <p
              style={{
                color: "#6b7280",
                marginBottom: 16,
                fontFamily: FONT,
                fontSize: 13,
              }}
            >
              {hasFilters
                ? "Try adjusting your search or filters"
                : "Upload your personal documents"}
            </p>
            {hasFilters ? (
              <button
                className="erp-btn erp-btn-outline"
                onClick={clearFilters}
                style={{ fontFamily: FONT }}
              >
                Clear Filters
              </button>
            ) : (
              <button
                className="erp-btn erp-btn-primary"
                onClick={openAdd}
                style={{ fontFamily: FONT }}
              >
                <Plus size={15} /> Upload Document
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div
              className="erp-card d-none d-md-block"
              style={{ padding: 0, overflow: "hidden" }}
            >
              <div className="table-responsive">
                <table
                  className="erp-table"
                  style={{ fontFamily: FONT, width: "100%" }}
                >
                  <thead>
                    <tr>
                      <th style={{ minWidth: 220 }}>Document</th>
                      <th style={{ minWidth: 140 }}>Category</th>
                      <th style={{ minWidth: 180 }}>File</th>
                      <th style={{ minWidth: 180 }}>Source</th>
                      <th style={{ width: 130 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedItems.map((doc) => {
                      const catStyle = getCategoryStyle(doc.doc_category);
                      const isEmployeeUpload =
                        doc.uploaded_by_role === "EMPLOYEE";

                      return (
                        <tr key={doc._id}>
                          {/* Document name + description */}
                          <td>
                            <div
                              style={{ fontWeight: 600, fontSize: 13.5 }}
                            >
                              {doc.doc_name}
                            </div>
                            {doc.description && (
                              <div
                                style={{
                                  fontSize: 11.5,
                                  color: "#6b7280",
                                  marginTop: 2,
                                  maxWidth: 280,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {doc.description}
                              </div>
                            )}
                          </td>

                          {/* Category */}
                          <td>
                            <span
                              className="erp-badge"
                              style={{
                                background: catStyle.bg,
                                color: catStyle.color,
                                fontWeight: 600,
                                fontSize: 11,
                              }}
                            >
                              {doc.doc_category}
                            </span>
                          </td>

                          {/* File info */}
                          <td>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                              }}
                            >
                              <FileText
                                size={14}
                                color="#6b7280"
                                style={{ flexShrink: 0 }}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div
                                  style={{
                                    fontSize: 12,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    maxWidth: 170,
                                    fontWeight: 500,
                                  }}
                                  title={doc.file_name}
                                >
                                  {doc.file_name}
                                </div>
                                <div
                                  style={{
                                    fontSize: 10.5,
                                    color: "#9ca3af",
                                  }}
                                >
                                  {formatSize(doc.file_size)}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Source • Manager or Me */}
                          <td>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                                marginBottom: 3,
                              }}
                            >
                              {isEmployeeUpload ? (
                                <span
                                  className="erp-badge"
                                  style={{
                                    background: "#fce7f3",
                                    color: "#9f1239",
                                    fontSize: 10,
                                    fontWeight: 700,
                                  }}
                                >
                                  <User size={9} /> By Me
                                </span>
                              ) : (
                                <span
                                  className="erp-badge"
                                  style={{
                                    background: "#ecfdf5",
                                    color: "#065f46",
                                    fontSize: 10,
                                    fontWeight: 700,
                                  }}
                                >
                                  <Shield size={9} /> From Manager
                                </span>
                              )}
                            </div>
                            <div
                              style={{ fontSize: 11, color: "#6b7280" }}
                            >
                              {doc.uploaded_by_name}
                            </div>
                            <div
                              style={{ fontSize: 10, color: "#9ca3af" }}
                            >
                              {formatDateTime(doc.created_at).split(",")[0]}
                            </div>
                          </td>

                          {/* Actions */}
                          <td>
                            <div className="d-flex gap-1">
                              <button
                                type="button"
                                onClick={() => setViewDoc(doc)}
                                className="erp-icon-btn"
                                title="View Document"
                                style={{
                                  padding: 6,
                                  color: "#4f46e5",
                                }}
                              >
                                <Eye size={13} />
                              </button>
                              {isEmployeeUpload && (
                                <button
                                  className="erp-icon-btn erp-icon-btn-danger"
                                  onClick={() => setConfirmDelete(doc)}
                                  title="Delete"
                                  style={{ padding: 6 }}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Cards */}
            <div className="d-md-none">
              {paginatedItems.map((doc) => {
                const catStyle = getCategoryStyle(doc.doc_category);
                const isEmployeeUpload = doc.uploaded_by_role === "EMPLOYEE";

                return (
                  <div
                    key={doc._id}
                    className="erp-card emp-doc-card"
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
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: 14.5,
                            color: "#0f172a",
                            wordBreak: "break-word",
                          }}
                        >
                          {doc.doc_name}
                        </div>
                        {doc.description && (
                          <div
                            style={{
                              fontSize: 12,
                              color: "#64748b",
                              marginTop: 2,
                              wordBreak: "break-word",
                            }}
                          >
                            {doc.description}
                          </div>
                        )}
                      </div>

                      <div className="emp-doc-card-actions">
                        <button
                          type="button"
                          className="emp-doc-icon-btn"
                          onClick={() => setViewDoc(doc)}
                          title="View Document"
                          style={{
                            color: "#4f46e5",
                            background: "#eef2ff",
                            borderColor: "#c7d2fe",
                          }}
                        >
                          <Eye size={14} />
                        </button>

                        {isEmployeeUpload && (
                          <button
                            type="button"
                            className="emp-doc-icon-btn"
                            onClick={() => setConfirmDelete(doc)}
                            title="Delete"
                            style={{
                              color: "#dc2626",
                              background: "#fef2f2",
                              borderColor: "#fecaca",
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
                      <span
                        className="erp-badge"
                        style={{
                          background: catStyle.bg,
                          color: catStyle.color,
                          fontWeight: 600,
                          fontSize: 11,
                        }}
                      >
                        {doc.doc_category}
                      </span>
                      {isEmployeeUpload ? (
                        <span
                          className="erp-badge"
                          style={{
                            background: "#fce7f3",
                            color: "#9f1239",
                            fontSize: 10,
                            fontWeight: 700,
                          }}
                        >
                          <User size={9} /> By Me
                        </span>
                      ) : (
                        <span
                          className="erp-badge"
                          style={{
                            background: "#ecfdf5",
                            color: "#065f46",
                            fontSize: 10,
                            fontWeight: 700,
                          }}
                        >
                          <Shield size={9} /> From Manager
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        fontSize: 12,
                        color: "#475569",
                        paddingTop: 8,
                        borderTop: "1px solid #f1f5f9",
                      }}
                    >
                      <span
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {doc.file_name} ({formatSize(doc.file_size)})
                      </span>
                      <span style={{ fontSize: 11, color: "#94a3b8", flexShrink: 0 }}>
                        {formatDateTime(doc.created_at).split(",")[0]}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            <div className="emp-doc-pagination">
              <div style={{ fontSize: 12.5, color: "#64748b" }}>
                Showing{" "}
                <strong>{(safePage - 1) * PAGE_SIZE + 1}</strong>–
                <strong>{Math.min(safePage * PAGE_SIZE, items.length)}</strong>{" "}
                of <strong>{items.length}</strong> documents
              </div>

              <div className="emp-doc-page-btns">
                <button
                  type="button"
                  className="emp-doc-page-btn"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={14} />
                </button>

                {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                  (pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      className={`emp-doc-page-btn ${
                        pageNum === safePage ? "active" : ""
                      }`}
                      onClick={() => setCurrentPage(pageNum)}
                    >
                      {pageNum}
                    </button>
                  )
                )}

                <button
                  type="button"
                  className="emp-doc-page-btn"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  aria-label="Next page"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ============================================
          View Document Modal (No auto-download, Download on click)
          ============================================ */}
      <Modal
        open={!!viewDoc}
        onClose={() => setViewDoc(null)}
        title={viewDoc ? viewDoc.doc_name : "Document Details"}
        footer={
          <>
            <button
              className="erp-btn erp-btn-outline"
              onClick={() => setViewDoc(null)}
              style={{ fontFamily: FONT }}
            >
              Close
            </button>
            {viewDoc?.file_id && (
              <button
                type="button"
                className="erp-btn erp-btn-primary"
                onClick={() => handleDownloadDocument(viewDoc)}
                disabled={downloadingDoc}
                style={{ fontFamily: FONT }}
              >
                <Download size={14} />
                {downloadingDoc ? "Downloading..." : "Download"}
              </button>
            )}
          </>
        }
      >
        {viewDoc && (
          <div style={{ fontFamily: FONT, fontSize: 13 }}>
            <div className="emp-doc-detail-box mb-3">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  marginBottom: 12,
                  paddingBottom: 12,
                  borderBottom: "1px solid #e2e8f0",
                }}
              >
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 10,
                    background: "#eef2ff",
                    color: "#4f46e5",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <FileText size={20} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: 15,
                      color: "#0f172a",
                      wordBreak: "break-word",
                    }}
                  >
                    {viewDoc.doc_name}
                  </div>
                  <div style={{ fontSize: 12, color: "#64748b" }}>
                    {viewDoc.file_name} • {formatSize(viewDoc.file_size)}
                  </div>
                </div>
              </div>

              <div className="emp-doc-detail-grid">
                <div>
                  <div className="emp-doc-detail-label">Category</div>
                  <div className="emp-doc-detail-val">{viewDoc.doc_category}</div>
                </div>
                <div>
                  <div className="emp-doc-detail-label">Uploaded By</div>
                  <div className="emp-doc-detail-val">
                    {viewDoc.uploaded_by_name}
                  </div>
                </div>
                <div>
                  <div className="emp-doc-detail-label">File Name</div>
                  <div className="emp-doc-detail-val">{viewDoc.file_name}</div>
                </div>
                <div>
                  <div className="emp-doc-detail-label">Uploaded Date</div>
                  <div className="emp-doc-detail-val">
                    {formatDateTime(viewDoc.created_at)}
                  </div>
                </div>
              </div>
            </div>

            {viewDoc.description && (
              <div className="emp-doc-detail-box">
                <div className="emp-doc-detail-label">Description</div>
                <div
                  className="emp-doc-detail-val"
                  style={{ fontWeight: 500, lineHeight: 1.5 }}
                >
                  {viewDoc.description}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ============================================
          Upload Modal
          ============================================ */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Upload Document"
        footer={
          <>
            <button
              className="erp-btn erp-btn-outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </button>
            <button
              className="erp-btn erp-btn-primary"
              onClick={handleSubmit}
              disabled={saving || uploading}
            >
              {uploading
                ? "Uploading..."
                : saving
                ? "Saving..."
                : "Upload"}
            </button>
          </>
        }
      >
        <div className="mb-3">
          <label className="erp-label">Category *</label>
          <select
            className="erp-input"
            value={form.doc_category}
            onChange={(e) =>
              setForm({ ...form, doc_category: e.target.value })
            }
            style={{ fontFamily: FONT }}
          >
            <option value="">Select Category</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="mb-3">
          <label className="erp-label">Document Name *</label>
          <input
            className="erp-input"
            placeholder="e.g., Document Name, Certificate"
            value={form.doc_name}
            onChange={(e) =>
              setForm({ ...form, doc_name: e.target.value })
            }
            style={{ fontFamily: FONT }}
          />
        </div>

        <div className="mb-3">
          <label className="erp-label">Description (Optional)</label>
          <textarea
            className="erp-input"
            rows={2}
            placeholder="Notes..."
            value={form.description}
            onChange={(e) =>
              setForm({ ...form, description: e.target.value })
            }
            style={{ resize: "vertical", fontFamily: FONT }}
          />
        </div>

        <div>
          <label className="erp-label">File * (Max 5MB)</label>
          {!file ? (
            <label
              htmlFor="emp-doc-file"
              style={{
                display: "block",
                border: "2px dashed #d1d5db",
                borderRadius: 10,
                padding: 20,
                textAlign: "center",
                cursor: "pointer",
                background: "#fafafa",
                transition: "all 0.15s",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.borderColor = "#4f46e5")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.borderColor = "#d1d5db")
              }
            >
              <Upload size={22} color="#6b7280" />
              <div
                style={{
                  marginTop: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  fontFamily: FONT,
                }}
              >
                Click to select file
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: "#6b7280",
                  marginTop: 2,
                  fontFamily: FONT,
                }}
              >
                PDF, DOC, Image, ZIP • Max 5MB
              </div>
            </label>
          ) : (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 12px",
                background: "#f9fafb",
                border: "1px solid var(--border)",
                borderRadius: 8,
              }}
            >
              <FileText size={18} color="#4f46e5" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontFamily: FONT,
                  }}
                >
                  {file.name}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: "#6b7280",
                    fontFamily: FONT,
                  }}
                >
                  {formatSize(file.size)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFile(null)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "#9ca3af",
                  padding: 4,
                }}
              >
                <X size={14} />
              </button>
            </div>
          )}
          <input
            id="emp-doc-file"
            type="file"
            style={{ display: "none" }}
            onChange={handleFileChange}
            accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.txt,.zip"
          />
        </div>
      </Modal>

      {/* ============================================
          Confirm Delete
          ============================================ */}
      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Delete Document?"
        footer={
          <>
            <button
              className="erp-btn erp-btn-outline"
              onClick={() => setConfirmDelete(null)}
            >
              Cancel
            </button>
            <button
              className="erp-btn erp-btn-danger"
              onClick={handleDelete}
            >
              Yes, Delete
            </button>
          </>
        }
      >
        <p style={{ margin: 0, color: "#6b7280", fontFamily: FONT }}>
          Delete <strong>{confirmDelete?.doc_name}</strong>? This cannot
          be undone.
        </p>
      </Modal>

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </Layout>
  );
};

export default EmployeeDocuments;