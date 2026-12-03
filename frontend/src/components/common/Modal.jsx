import { useEffect } from "react";
import { X } from "lucide-react";

const FONT = "'Inter', 'Segoe UI', -apple-system, sans-serif";

const Modal = ({ open, onClose, title, children, footer }) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;

  return (
    <>
      <style>{`
        .erp-modal-overlay-wrap {
          position: fixed;
          inset: 0;
          z-index: 1060;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px 16px;
          font-family: ${FONT};
        }
        .erp-modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.52);
          backdrop-filter: blur(2px);
          z-index: 1055;
        }
        .erp-modal-box {
          position: relative;
          z-index: 1061;
          width: 100%;
          max-width: 680px;
          max-height: calc(100vh - 48px);
          background: #ffffff;
          border-radius: 14px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 20px 45px -10px rgba(15, 23, 42, 0.25);
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        .erp-modal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 16px 20px;
          border-bottom: 1px solid #e2e8f0;
          background: #ffffff;
          flex-shrink: 0;
        }
        .erp-modal-title {
          margin: 0;
          font-size: 17px;
          font-weight: 700;
          color: #0f172a;
        }
        .erp-modal-close {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          border: 1px solid #e2e8f0;
          background: #f8fafc;
          color: #475569;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .erp-modal-close:hover {
          background: #f1f5f9;
          color: #0f172a;
        }
        .erp-modal-body {
          padding: 20px;
          overflow-y: auto;
          flex: 1 1 auto;
        }
        .erp-modal-footer {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 10px;
          padding: 14px 20px;
          border-top: 1px solid #e2e8f0;
          background: #f8fafc;
          flex-shrink: 0;
        }

        @media (max-width: 767px) {
          .erp-modal-overlay-wrap {
            padding: 14px 10px;
          }
          .erp-modal-box {
            max-height: calc(100vh - 28px);
            border-radius: 12px;
          }
          .erp-modal-header {
            padding: 14px 16px;
          }
          .erp-modal-title {
            font-size: 15.5px;
          }
          .erp-modal-body {
            padding: 16px;
          }
          .erp-modal-footer {
            padding: 12px 16px;
          }
        }
      `}</style>

      <div className="erp-modal-backdrop" onClick={onClose} />
      <div className="erp-modal-overlay-wrap" onClick={onClose}>
        <div className="erp-modal-box" onClick={(e) => e.stopPropagation()}>
          <div className="erp-modal-header">
            <h3 className="erp-modal-title">{title}</h3>
            <button
              type="button"
              className="erp-modal-close"
              onClick={onClose}
              aria-label="Close modal"
            >
              <X size={18} />
            </button>
          </div>
          <div className="erp-modal-body">{children}</div>
          {footer && <div className="erp-modal-footer">{footer}</div>}
        </div>
      </div>
    </>
  );
};

export default Modal;