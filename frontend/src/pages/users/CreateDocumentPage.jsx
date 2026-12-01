import { useState } from "react";
import { useNavigate } from "react-router-dom";
import BackButton from "../../components/ui/BackButton";
import ConfirmSaveOrDraft from "../../components/common/ConfirmSaveOrDraft";
import PopUpFeedback from "../../components/common/PopUpFeedback";
import DocumentForm from "../../components/forms/DocumentForm";

const REQUIRED_ARCHIVE_FIELDS = [
  ["jobName", "Nama Pekerjaan"],
  ["documentType", "Jenis Dokumen"],
  ["documentNumber", "Nomor Dokumen"],
  ["workExecution", "Pelaksanaan Pekerjaan"],
  ["workUnit", "Unit Pekerjaan"],
  ["contractDate", "Tanggal Kontrak"],
  ["workDate", "Tanggal Pekerjaan"],
  ["file", "Dokumen"],
];

function CreateDocumentPage({
  user,
  documentTypeOptions,
  onSaveDocument,
}) {
  const navigate = useNavigate();
  const [pendingData, setPendingData] = useState(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const handleFormSubmit = (formData) => {
    setPendingData(formData);
    setIsConfirmOpen(true);
  };

  const handleCancelForm = () => {
    navigate("/arsip-saya");
  };

  const handleCancelSaveChoice = () => {
    if (isSaving) return;

    setIsConfirmOpen(false);
    setPendingData(null);
  };

  const handleSave = async (status) => {
    if (!pendingData || isSaving) return;

    if (status === "PUBLISHED") {
      const missingFields = REQUIRED_ARCHIVE_FIELDS
        .filter(([fieldName]) => {
          const value = pendingData[fieldName];
          return (
            value === null ||
            value === undefined ||
            (typeof value === "string" && value.trim() === "")
          );
        })
        .map(([, label]) => label);

      if (missingFields.length > 0) {
        setIsConfirmOpen(false);
        setFeedback({
          variant: "error",
          title: "Lengkapi Data Arsip",
          description: `Untuk menyimpan sebagai arsip, isi: ${missingFields.join(", ")}. Nilai pekerjaan boleh dikosongkan.`,
        });
        return;
      }
    }

    setIsSaving(true);

    const documentToSave = {
      ...pendingData,
      status,
      createdBy: user?.id,
    };

    try {
      await onSaveDocument?.(documentToSave, status);

      setIsConfirmOpen(false);
      setFeedback({
        variant: "success",
        title:
          status === "DRAFT"
            ? "Draft Berhasil Dibuat"
            : "Arsip Dokumen Berhasil Dibuat",
        destination: status === "DRAFT" ? "/draft-saya" : "/arsip-saya",
      });
      setPendingData(null);
    } catch (error) {
      setIsConfirmOpen(false);
      setFeedback({
        variant: "error",
        title: "Gagal Menyimpan Dokumen",
        description:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan. Silakan coba lagi.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleFeedbackClose = () => {
    const destination = feedback?.destination;
    setFeedback(null);

    if (destination) navigate(destination);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 lg:px-8">
      <BackButton to="/arsip-saya" />

      <div className="mt-8">
        <DocumentForm
          team={user?.team}
          documentTypeOptions={documentTypeOptions}
          onSubmit={handleFormSubmit}
          onCancel={handleCancelForm}
          isSubmitting={isSaving}
          allowIncompleteSubmit
        />
      </div>

      <ConfirmSaveOrDraft
        isOpen={isConfirmOpen}
        onCancel={handleCancelSaveChoice}
        onSaveAsDraft={() => handleSave("DRAFT")}
        onSaveAsArchive={() => handleSave("PUBLISHED")}
        isSaving={isSaving}
      />

      <PopUpFeedback
        isOpen={Boolean(feedback)}
        title={feedback?.title}
        description={feedback?.description}
        variant={feedback?.variant}
        onClose={handleFeedbackClose}
      />
    </div>
  );
}

export default CreateDocumentPage;
