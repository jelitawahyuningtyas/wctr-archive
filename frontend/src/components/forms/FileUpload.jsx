import { useRef, useState } from "react";
import { CloudUpload } from "lucide-react";

const FileUpload = ({ name = "attachments", files = [], existingFiles = [], onFileChange, accept, disabled = false, error }) => {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const selectFiles = (nextFiles) => {
    if (!nextFiles.length || disabled) return;
    onFileChange?.(nextFiles);
  };
  const handleInputChange = (event) => {
    selectFiles(Array.from(event.target.files || []));
    event.target.value = "";
  };
  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    selectFiles(Array.from(event.dataTransfer.files || []));
  };

  return (
    <div className="w-full">
      <div
        onDragOver={(event) => { event.preventDefault(); if (!disabled) setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex min-h-24 w-full items-center justify-center gap-4 rounded-md border border-dashed bg-baby-green px-4 py-5 text-emerald transition-colors ${isDragging ? "border-emerald bg-baby-green/70" : "border-emerald"} ${error ? "border-red" : ""} ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
      >
        <CloudUpload size={44} strokeWidth={2.5} />
        <div className="flex min-w-0 flex-col items-start gap-1">
          <span className="max-w-full truncate text-sm">
            {files.length ? `${files.length} file baru dipilih` : existingFiles.length ? `${existingFiles.length} lampiran tersimpan` : "Drag your file"}
          </span>
          <button type="button" disabled={disabled} onClick={() => inputRef.current?.click()} className="rounded border border-emerald bg-white px-2 py-0.5 text-sm text-emerald transition-colors hover:bg-baby-green disabled:cursor-not-allowed">
            {files.length || existingFiles.length ? "Pilih file" : "Or browse here..."}
          </button>
          {(files.length > 0 || existingFiles.length > 0) && <span className="max-w-full text-xs">{[...existingFiles.map((item) => item.name || item.file_name), ...files.map((item) => item.name)].filter(Boolean).join(", ")}</span>}
          <span className="text-xs">Maksimal 5 file, 10 MB per file.</span>
        </div>
        <input ref={inputRef} type="file" name={name} accept={accept} disabled={disabled} multiple onChange={handleInputChange} className="sr-only" />
      </div>
      {error && <p className="mt-1 text-left text-sm italic text-red">{error}</p>}
    </div>
  );
};

export default FileUpload;
