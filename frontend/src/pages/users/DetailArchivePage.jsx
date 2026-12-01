import { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";

import ArchiveDetailCard from "../../components/cards/ArchiveDetailCard";
import BackButton from "../../components/ui/BackButton";
import { downloadAttachment as fetchAttachment, fetchDocument } from "../../services/api";

function DetailArchivePage() {
  const { documentId } = useParams();
  const location = useLocation();
  const isCompanyArchive = location.pathname.startsWith("/arsip-perusahaan/");
  const backTo = isCompanyArchive ? "/arsip-perusahaan" : "/arsip-saya";

  const [loadState, setLoadState] = useState({ documentId: null, archive: null, error: "" });
  const [downloadError, setDownloadError] = useState("");
  useEffect(() => {
    let active = true;
    fetchDocument(documentId).then((document) => {
      if (active) setLoadState({ documentId, archive: document, error: "" });
    }).catch((requestError) => {
      if (active) setLoadState({ documentId, archive: null, error: requestError.message });
    });
    return () => { active = false; };
  }, [documentId]);

  const handleDownload = async (attachment) => {
    try {
      const objectUrl = await fetchAttachment(attachment);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = attachment.name;
      link.click();
      URL.revokeObjectURL(objectUrl);
    } catch (requestError) { setDownloadError(requestError.message); }
  };
  const loading = loadState.documentId !== documentId;
  const archive = loading ? null : loadState.archive;
  const error = loading ? "" : loadState.error;

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 lg:px-8">
      <BackButton to={backTo} />

      {loading ? <p role="status" className="py-8 text-center text-emerald">Memuat detail arsip...</p> : archive ? (
        <div className="mt-6 sm:mt-8">
          <>{downloadError && <p role="alert" className="mb-3 text-sm text-red">{downloadError}</p>}<ArchiveDetailCard archive={archive} onDownload={handleDownload} /></>
        </div>
      ) : (
        <section
          className="mx-auto mt-8 max-w-5xl rounded-2xl bg-white px-6 py-12 text-center shadow-xl sm:px-10"
          role="status"
        >
          <h1 className="text-xl font-semibold text-black sm:text-2xl">
            Arsip tidak ditemukan
          </h1>
          <p className="mt-2 text-dark-grey-green">
            {error || "Arsip mungkin sudah dihapus atau alamatnya tidak valid."}
          </p>
        </section>
      )}
    </main>
  );
}

export default DetailArchivePage;
