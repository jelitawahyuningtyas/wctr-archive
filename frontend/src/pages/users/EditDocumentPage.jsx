import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import ConfirmSaveOrDraft from "../../components/common/ConfirmSaveOrDraft";
import PopUpFeedback from "../../components/common/PopUpFeedback";
import BackButton from "../../components/ui/BackButton";
import DocumentForm from "../../components/forms/DocumentForm";
import { fetchDocument, fetchDraft } from "../../services/api";

const REQUIRED_ARCHIVE_FIELDS = [
  ["jobName", "Nama Pekerjaan"], ["documentType", "Jenis Dokumen"],
  ["documentNumber", "Nomor Dokumen"], ["workExecution", "Pelaksanaan Pekerjaan"],
  ["workUnit", "Unit Pekerjaan"], ["contractDate", "Tanggal Kontrak"], ["workDate", "Tanggal Pekerjaan"],
];

function EditDocumentPage({ mode = "archive", user, documentTypeOptions = [], onUpdateDocument }) {
  const { documentId } = useParams();
  const navigate = useNavigate();
  const isDraft = mode === "draft";
  const backTo = isDraft ? "/draft-saya" : "/arsip-saya";
  const [loadState, setLoadState] = useState({ documentId: null, document: null, error: "" });
  const [pendingData, setPendingData] = useState(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let active = true;
    (isDraft ? fetchDraft(documentId) : fetchDocument(documentId)).then((document) => {
      if (active) {
        if (document.status !== (isDraft ? "DRAFT" : "PUBLISHED") || document.createdBy !== user?.id) {
          setLoadState({ documentId, document: null, error: "Dokumen tidak ditemukan atau bukan milik akun ini." });
        } else setLoadState({ documentId, document, error: "" });
      }
    }).catch((error) => { if (active) setLoadState({ documentId, document: null, error: error.message }); });
    return () => { active = false; };
  }, [documentId, isDraft, user?.id]);
  const loading = loadState.documentId !== documentId;
  const documentToEdit = loading ? null : loadState.document;
  const loadError = loading ? "" : loadState.error;

  const handleFormSubmit = (formData) => {
    if (isDraft) { setPendingData(formData); setIsConfirmOpen(true); }
    else void handleSave(formData, "PUBLISHED");
  };

  const handleSave = async (formData, status) => {
    if (!documentToEdit || !formData || isSaving) return;
    if (status === "PUBLISHED") {
      const missing = REQUIRED_ARCHIVE_FIELDS.filter(([field]) => !String(formData[field] ?? "").trim()).map(([, label]) => label);
      if (!formData.files?.length && !documentToEdit.attachments?.length) missing.push("Lampiran");
      if (missing.length) {
        setIsConfirmOpen(false);
        setFeedback({ variant: "error", title: "Lengkapi Data Arsip", description: `Untuk memublikasikan arsip, isi: ${missing.join(", ")}. Nilai pekerjaan boleh dikosongkan.` });
        return;
      }
    }
    setIsSaving(true);
    try {
      await onUpdateDocument({ ...formData, ...documentToEdit, ...formData, status: documentToEdit.status }, status);
      setIsConfirmOpen(false);
      setPendingData(null);
      setFeedback({ variant: "success", title: status === "DRAFT" ? "Draft Berhasil Diperbarui" : "Arsip Berhasil Diperbarui", destination: status === "DRAFT" ? "/draft-saya" : "/arsip-saya" });
    } catch (error) {
      setIsConfirmOpen(false);
      setFeedback({ variant: "error", title: "Gagal Menyimpan Perubahan", description: error.message || "Terjadi kesalahan. Silakan coba lagi." });
    } finally { setIsSaving(false); }
  };

  const handleFeedbackClose = () => {
    const destination = feedback?.destination;
    setFeedback(null);
    if (destination) navigate(destination);
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 lg:px-8">
      <BackButton to={backTo} />
      {loading ? <p role="status" className="py-10 text-center text-emerald">Memuat dokumen...</p> : documentToEdit ? (
        <div className="mt-6 sm:mt-8"><DocumentForm key={documentToEdit.id} initialData={documentToEdit} team={user?.team} documentTypeOptions={documentTypeOptions} heading={isDraft ? "Edit Draft Dokumen" : "Edit Arsip Dokumen"} onSubmit={handleFormSubmit} onCancel={() => navigate(backTo)} isSubmitting={isSaving} allowIncompleteSubmit={isDraft} /></div>
      ) : <section className="mx-auto mt-8 max-w-5xl rounded-2xl bg-white px-6 py-12 text-center shadow-xl sm:px-10" role="alert"><h1 className="text-xl font-semibold text-black sm:text-2xl">{isDraft ? "Draft tidak ditemukan" : "Arsip tidak ditemukan"}</h1><p className="mt-2 text-dark-grey-green">{loadError || "Dokumen mungkin sudah dihapus atau alamatnya tidak valid."}</p></section>}
      <ConfirmSaveOrDraft isOpen={isConfirmOpen} onCancel={() => { if (!isSaving) { setIsConfirmOpen(false); setPendingData(null); } }} onSaveAsDraft={() => handleSave(pendingData, "DRAFT")} onSaveAsArchive={() => handleSave(pendingData, "PUBLISHED")} isSaving={isSaving} />
      <PopUpFeedback isOpen={Boolean(feedback)} title={feedback?.title} description={feedback?.description} variant={feedback?.variant} onClose={handleFeedbackClose} />
    </main>
  );
}

export default EditDocumentPage;
