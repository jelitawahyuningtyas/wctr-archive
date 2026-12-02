import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { fetchSignedAttachment } from "../../services/api";
import { createAttachmentObjectUrl, revokeAttachmentObjectUrl } from "../../services/attachmentObjectUrl";

const getAttachmentName = (attachment) => {
  if (typeof attachment === "string") {
    const path = attachment.split(/[?#]/)[0];
    return path.split(/[\\/]/).pop() || "Dokumen terlampir";
  }

  return (
    attachment?.name ||
    attachment?.originalName ||
    attachment?.fileName ||
    "Dokumen terlampir"
  );
};

const AttachmentCard = ({ attachment, onDownload }) => {
  const fileName = getAttachmentName(attachment);
  const fileType = (
    attachment?.type ||
    attachment?.mimeType ||
    ""
  ).toLowerCase();
  const [objectUrlState, setObjectUrlState] = useState({
    attachment: null,
    url: "",
  });

  useEffect(() => {
    const remoteUrl = attachment?.downloadUrl;
    if (!remoteUrl) return undefined;
    let active = true;
    let objectUrl = "";
    fetchSignedAttachment(remoteUrl).then((blob) => {
      if (!active) return;
      objectUrl = createAttachmentObjectUrl(blob);
      setObjectUrlState({ attachment, url: objectUrl });
    }).catch(() => {});
    return () => {
      active = false;
      revokeAttachmentObjectUrl(objectUrl);
    };
  }, [attachment]);

  useEffect(() => {
    if (typeof Blob === "undefined" || !(attachment instanceof Blob)) {
      return undefined;
    }

    const objectUrl = createAttachmentObjectUrl(attachment);
    const frameId = requestAnimationFrame(() => {
      setObjectUrlState({ attachment, url: objectUrl });
    });

    return () => {
      cancelAnimationFrame(frameId);
      revokeAttachmentObjectUrl(objectUrl);
    };
  }, [attachment]);

  const localFileUrl =
    objectUrlState.attachment === attachment ? objectUrlState.url : "";

  const remotePreviewUrl =
    typeof attachment === "string"
      ? attachment
      : attachment?.previewUrl ||
        attachment?.url ||
        attachment?.fileUrl ||
        "";
  const previewUrl = remotePreviewUrl || localFileUrl;
  const downloadUrl =
    typeof attachment === "string"
      ? attachment
      : attachment?.downloadUrl ||
        attachment?.fileUrl ||
        attachment?.url ||
        localFileUrl;
  const isImage =
    fileType.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(fileName);
  const isPdf =
    fileType === "application/pdf" || /\.pdf$/i.test(fileName);

  const downloadContent = (
    <>
      <span>Download</span>
      <Download size={18} aria-hidden="true" />
    </>
  );

  return (
    <article className="w-full">
      <h3 className="break-words text-base font-medium text-black sm:text-lg">
        {fileName}
      </h3>

      <div className="mt-3 flex min-h-56 w-full items-center justify-center overflow-hidden bg-baby-green p-4 sm:min-h-64">
        {previewUrl && isImage ? (
          <img
            src={previewUrl}
            alt={`Pratinjau ${fileName}`}
            className="max-h-72 w-full object-contain"
            loading="lazy"
          />
        ) : previewUrl && isPdf ? (
          <iframe
            src={previewUrl}
            title={`Pratinjau ${fileName}`}
            className="h-72 w-full border-0"
            loading="lazy"
          />
        ) : (
          <div className="flex flex-col items-center gap-3 py-8 text-center text-emerald/70">
            <FileText size={72} strokeWidth={1.5} aria-hidden="true" />
            <p className="text-sm">
              Pratinjau tidak tersedia untuk format ini. Unduh file untuk
              membukanya.
            </p>
          </div>
        )}
      </div>

      <div className="mt-3">
        {onDownload ? (
          <button
            type="button"
            onClick={() => onDownload(attachment)}
            className="inline-flex items-center gap-1 text-sm italic text-emerald underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald"
          >
            {downloadContent}
          </button>
        ) : downloadUrl ? (
          <a
            href={downloadUrl}
            download={fileName}
            className="inline-flex items-center gap-1 text-sm italic text-emerald underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald"
          >
            {downloadContent}
          </a>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex cursor-not-allowed items-center gap-1 text-sm italic text-emerald/50"
          >
            {downloadContent}
          </span>
        )}
      </div>
    </article>
  );
};

export default AttachmentCard;
