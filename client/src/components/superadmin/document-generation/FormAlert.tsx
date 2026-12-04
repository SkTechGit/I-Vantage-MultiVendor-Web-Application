"use client";

import { forwardRef } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { GlobalAlertState } from "./document-generation.types";

interface FormAlertProps {
  alert: GlobalAlertState | null;
  onClose: () => void;
}

export const FormAlert = forwardRef<HTMLDivElement, FormAlertProps>(
  function FormAlert({ alert, onClose }, ref) {
    const isVisible = Boolean(alert);
    const className = alert
      ? `alert-banner alert-${alert.type}`
      : "alert-banner";

    return (
      <div
        ref={ref}
        id="globalAlert"
        className={className}
        role="alert"
        aria-live="polite"
        hidden={!isVisible}
      >
        <div className="alert-icon flex shrink-0 items-center justify-center pt-0.5" aria-hidden="true">
          {alert?.type === "success" ? (
            <CheckCircle2 size={20} />
          ) : alert?.type === "info" ? (
            <Info size={20} />
          ) : (
            <AlertCircle size={20} />
          )}
        </div>
        <div className="alert-content">
          <strong className="alert-title">{alert?.title || ""}</strong>
          {alert?.isSubmissionFailure ? (
            <p className="alert-message">
              Unable to complete the request:
              <br />
              <strong>{alert.message}</strong>
              <br />
              <br />
              Please check the n8n execution history before retrying. The
              workflow may already have processed the request.
            </p>
          ) : (
            <p className="alert-message">{alert?.message || ""}</p>
          )}
        </div>
        <button
          type="button"
          className="alert-close"
          aria-label="Close notification"
          onClick={onClose}
        >
          &times;
        </button>
      </div>
    );
  }
);
