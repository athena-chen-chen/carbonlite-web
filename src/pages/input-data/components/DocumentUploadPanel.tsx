import type { ChangeEvent, DragEvent, Ref } from 'react';
import {
  uploadCardStyle,
  uploadDropzoneStyle,
  fileInfoStyle,
  selectedFileListStyle,
  uploadWorkflowStyle,
  uploadWorkflowStepStyle,
  uploadWorkflowNumberStyle,
  uploadActionStackStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
} from '../../UploadPage.styles';

type DocumentUploadPanelProps = {
  selectedFiles: File[];
  isDraggingUpload: boolean;
  isProcessing: boolean;
  canUploadData: boolean;
  uploadAccept: string;
  uploadExtractInProgress: boolean;
  automaticExtractionEnabled: boolean;
  fileInputRef: Ref<HTMLInputElement>;
  uploadDisabledReason?: string;
  extractionDisabledReason?: string;
  onUploadOnly: () => void | Promise<void>;
  onChooseFiles: () => void;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onDragEnter: (event: DragEvent<HTMLDivElement>) => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onUploadAndExtract: () => void | Promise<void>;
};

export function DocumentUploadPanel({
  selectedFiles,
  isDraggingUpload,
  isProcessing,
  canUploadData,
  uploadAccept,
  uploadExtractInProgress,
  automaticExtractionEnabled,
  fileInputRef,
  uploadDisabledReason,
  extractionDisabledReason,
  onUploadOnly,
  onChooseFiles,
  onFileChange,
  onDragEnter,
  onDragOver,
  onDragLeave,
  onDrop,
  onUploadAndExtract,
}: DocumentUploadPanelProps) {
  return (
    <div style={uploadCardStyle}>
      <h2 style={{ marginTop: 0 }}>Upload documents</h2>
      <p style={{ color: '#666' }}>
        Upload utility bills, fuel invoices, hotel receipts, and other source documents.
      </p>

      <div style={{ display: 'grid', gap: 16, maxWidth: 700 }}>
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            if (!isProcessing && canUploadData) onChooseFiles();
          }}
          onKeyDown={(event) => {
            if (isProcessing || !canUploadData) return;
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onChooseFiles();
            }
          }}
          onDragEnter={onDragEnter}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          aria-disabled={isProcessing || !canUploadData}
          title={!canUploadData ? uploadDisabledReason : undefined}
          style={uploadDropzoneStyle(isDraggingUpload, isProcessing || !canUploadData)}
        >
          <strong>
            {isDraggingUpload ? 'Drop files here' : 'Drop files here or choose files'}
          </strong>
          <span style={{ color: '#666' }}>
            Supported documents: PDF, JPG, JPEG, PNG. Max 10 MB.
          </span>
        </div>

         <input
          ref={fileInputRef}
          id="document-upload-input"
          type="file"
          onChange={onFileChange}
          accept={uploadAccept}
          style={{ display: 'none' }}
          multiple
        />

        {selectedFiles.length > 0 ? (
          <div style={fileInfoStyle}>
            <strong>
              Selected file{selectedFiles.length === 1 ? '' : 's'}:
            </strong>
            <ul style={selectedFileListStyle}>
              {selectedFiles.map((file) => (
                <li key={`${file.name}-${file.size}-${file.lastModified}`}>
                  {file.name} · {file.type || 'Unknown'} · {file.size} bytes
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div style={uploadWorkflowStyle} aria-label="Input data local steps">
          {(automaticExtractionEnabled
            ? ['Select source document', 'Extract activity data', 'Review parser results', 'Save rows for review']
            : ['Select source document', 'Upload source document', 'Use manual entry or spreadsheet import']
          ).map((step, index) => (
            <div key={step} style={uploadWorkflowStepStyle}>
              <span style={uploadWorkflowNumberStyle}>{index + 1}</span>
              <span>{step}</span>
            </div>
          ))}
        </div>

        <div style={uploadActionStackStyle}>
          <button
            type="button"
            onClick={onUploadAndExtract}
            disabled={isProcessing || selectedFiles.length === 0 || !canUploadData || !automaticExtractionEnabled}
            style={primaryButtonStyle(isProcessing || selectedFiles.length === 0 || !canUploadData || !automaticExtractionEnabled)}
            title={
              !canUploadData
                ? uploadDisabledReason
                : extractionDisabledReason
                ?? (selectedFiles.length === 0
                  ? 'Select a document before extracting data.'
                  : 'Upload the selected document and extract activity data.')
            }
            aria-describedby={!automaticExtractionEnabled ? 'document-ai-availability' : undefined}
          >
            {uploadExtractInProgress && automaticExtractionEnabled ? 'Extracting...' : 'Extract data'}
          </button>
          <button
            type="button"
            onClick={onUploadOnly}
            disabled={isProcessing || selectedFiles.length === 0 || !canUploadData}
            style={automaticExtractionEnabled
              ? { ...secondaryButtonStyle, opacity: isProcessing || selectedFiles.length === 0 || !canUploadData ? 0.5 : 1 }
              : primaryButtonStyle(isProcessing || selectedFiles.length === 0 || !canUploadData)}
          >
            Upload document
          </button>
        </div>
      </div>
    </div>
  );
}
