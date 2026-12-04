"use client";

interface DocumentSelectionProps {
  genLeaveLicense: boolean;
  genClientUndertaking: boolean;
  genNoc: boolean;
  error?: string;
  onToggle: (
    field: "gen_leave_license" | "gen_client_undertaking" | "gen_noc",
    checked: boolean
  ) => void;
}

export function DocumentSelection({
  genLeaveLicense,
  genClientUndertaking,
  genNoc,
  error,
  onToggle,
}: DocumentSelectionProps) {
  return (
    <div
      className={`form-group full-width${error ? " is-invalid" : ""}`}
      id="docs_to_generate_group"
      aria-invalid={error ? "true" : "false"}
    >
      <label className="form-label required" id="docs_to_generate_label">
        Documents to Generate
      </label>
      <p className="field-hint">
        Select at least one document to generate for this client.
      </p>

      <div
        className="checkbox-group"
        role="group"
        aria-labelledby="docs_to_generate_label"
        aria-describedby="docs_to_generate_error"
      >
        {/* Leave & License */}
        <label className="checkbox-card" htmlFor="gen_leave_license">
          <input
            type="checkbox"
            id="gen_leave_license"
            name="gen_leave_license"
            className="checkbox-input"
            checked={genLeaveLicense}
            onChange={(e) => onToggle("gen_leave_license", e.target.checked)}
          />
          <span className="checkbox-indicator" aria-hidden="true">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="3.5 8.5 6.5 11.5 12.5 4.5" />
            </svg>
          </span>
          <span className="checkbox-label-text">Leave &amp; License</span>
        </label>

        {/* Client Undertaking */}
        <label className="checkbox-card" htmlFor="gen_client_undertaking">
          <input
            type="checkbox"
            id="gen_client_undertaking"
            name="gen_client_undertaking"
            className="checkbox-input"
            checked={genClientUndertaking}
            onChange={(e) =>
              onToggle("gen_client_undertaking", e.target.checked)
            }
          />
          <span className="checkbox-indicator" aria-hidden="true">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="3.5 8.5 6.5 11.5 12.5 4.5" />
            </svg>
          </span>
          <span className="checkbox-label-text">Client Undertaking</span>
        </label>

        {/* NOC */}
        <label className="checkbox-card" htmlFor="gen_noc">
          <input
            type="checkbox"
            id="gen_noc"
            name="gen_noc"
            className="checkbox-input"
            checked={genNoc}
            onChange={(e) => onToggle("gen_noc", e.target.checked)}
          />
          <span className="checkbox-indicator" aria-hidden="true">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="3.5 8.5 6.5 11.5 12.5 4.5" />
            </svg>
          </span>
          <span className="checkbox-label-text">NOC</span>
        </label>
      </div>

      <span
        id="docs_to_generate_error"
        className="error-text"
        role="alert"
        aria-live="polite"
      >
        {error || ""}
      </span>
    </div>
  );
}
