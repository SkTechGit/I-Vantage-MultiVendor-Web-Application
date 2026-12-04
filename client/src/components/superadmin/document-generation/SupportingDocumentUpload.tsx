"use client";

import { useRef, useState } from "react";
import {
  DOC_GEN_CONFIG,
  formatBytes,
  getBadgeClass,
  getFileExtension,
} from "./document-generation.utils";

interface SupportingDocumentUploadProps {
  selectedFiles: File[];
  error?: string;
  onAddFiles: (files: FileList | null) => void;
  onRemoveFile: (index: number) => void;
}

export function SupportingDocumentUpload({
  selectedFiles,
  error,
  onAddFiles,
  onRemoveFile,
}: SupportingDocumentUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const totalBytes = selectedFiles.reduce((total, file) => total + file.size, 0);

  const openPicker = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="form-group full-width">
      <label className="form-label required">Upload Client Documents</label>
      <p className="field-hint">
        Attach at least one document. Supported formats:{" "}
        <strong>PDF, DOC, DOCX, JPG, JPEG, PNG</strong> (Max{" "}
        <span id="maxSingleSizeText">{DOC_GEN_CONFIG.maxSingleFileMB} MB</span>{" "}
        per file,{" "}
        <span id="maxTotalSizeText">{DOC_GEN_CONFIG.maxTotalFileMB} MB</span>{" "}
        total).
      </p>

      {/* Drag and drop zone */}
      <div
        id="dropZone"
        className={`drop-zone${isDragOver ? " drag-over" : ""}${error ? " is-invalid" : ""}`}
        tabIndex={0}
        role="button"
        aria-label="Upload files: Drag and drop files here or click to browse"
        aria-invalid={error ? "true" : "false"}
        onClick={(event) => {
          const target = event.target as HTMLElement;
          if (!target.closest("#browseFilesBtn")) {
            openPicker();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openPicker();
          }
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setIsDragOver(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setIsDragOver(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setIsDragOver(false);
        }}
        onDragEnd={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setIsDragOver(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setIsDragOver(false);
          if (event.dataTransfer && event.dataTransfer.files) {
            onAddFiles(event.dataTransfer.files);
          }
        }}
      >
        <div className="drop-zone-icon" aria-hidden="true">
          <svg
            width="40"
            height="40"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </div>
        <div className="drop-zone-text">
          <span className="drop-zone-primary">
            Choose files or drag &amp; drop them here
          </span>
          <span className="drop-zone-secondary">
            Select multiple documents in PDF, Word, or Image format
          </span>
        </div>
        <button
          type="button"
          id="browseFilesBtn"
          className="btn btn-outline"
          onClick={(event) => {
            event.stopPropagation();
            openPicker();
          }}
        >
          Browse Files
        </button>
      </div>

      {/* Hidden Native File Input (outside drop-zone to prevent click bubbling) */}
      <input
        ref={fileInputRef}
        type="file"
        id="user_documents"
        name="user_documents"
        multiple
        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png"
        className="visually-hidden"
        aria-describedby="user_documents_error"
        onChange={(event) => {
          onAddFiles(event.target.files);
          event.target.value = "";
        }}
      />

      {/* Upload inline error message */}
      <span
        id="user_documents_error"
        className="error-text"
        role="alert"
        aria-live="polite"
      >
        {error || ""}
      </span>

      {/* Selected Files List */}
      <div
        id="fileListContainer"
        className="file-list-container"
        hidden={selectedFiles.length === 0}
      >
        <div className="file-list-header">
          <span className="file-list-title">
            Selected Documents (
            <span id="fileCount">{selectedFiles.length}</span>)
          </span>
          <span id="fileTotalSize" className="file-list-total-size">
            {selectedFiles.length === 0
              ? "0 KB"
              : `${formatBytes(totalBytes)} / ${DOC_GEN_CONFIG.maxTotalFileMB} MB`}
          </span>
        </div>
        <ul
          id="fileList"
          className="file-list"
          aria-label="Selected files to upload"
        >
          {selectedFiles.map((file, index) => {
            const ext = getFileExtension(file.name);
            const badgeClass = getBadgeClass(ext);
            return (
              <li
                key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                className="file-item"
              >
                <div className="file-info">
                  <span className={`file-badge ${badgeClass}`}>
                    {ext.toUpperCase() || "FILE"}
                  </span>
                  <span className="file-name" title={file.name}>
                    {file.name}
                  </span>
                  <span className="file-size">{formatBytes(file.size)}</span>
                </div>
                <button
                  type="button"
                  className="btn-file-remove"
                  aria-label={`Remove ${file.name}`}
                  title="Remove file"
                  onClick={(event) => {
                    event.stopPropagation();
                    onRemoveFile(index);
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    <line x1="10" y1="11" x2="10" y2="17" />
                    <line x1="14" y1="11" x2="14" y2="17" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
