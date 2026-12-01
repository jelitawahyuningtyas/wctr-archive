import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, ChevronUp, FileText } from "lucide-react";

import FilterButton from "../../components/ui/FilterButton";
import SearchBar from "../../components/ui/SearchBar";
import Pagination from "../../components/ui/Pagination";
import DocumentList from "../../components/documents/DocumentList";
import ConfirmDelete from "../../components/common/ConfirmDelete";
import PopUpFeedback from "../../components/common/PopUpFeedback";

import useDraftList from "../../hooks/useDraftList";

const PAGE_SIZE = 10;

function DraftsPage({ documentTypeOptions = [], refreshKey = 0, onDeleteDocument }) {
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDocumentType, setSelectedDocumentType] = useState("");
  const [isTypeFilterOpen, setIsTypeFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [draftToDelete, setDraftToDelete] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const { documents: pageDrafts, pagination, isLoading, error } = useDraftList({
    search: searchTerm, page: currentPage, limit: PAGE_SIZE, documentTypeId: selectedDocumentType,
  }, refreshKey);
  const totalPages = Math.max(1, pagination?.totalPages || 1);
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const handleSearchChange = (event) => {
    setSearchTerm(event.target.value);
    setCurrentPage(1);
  };

  const handleDocumentTypeSelect = (documentType) => {
    // Klik jenis yang aktif sekali lagi untuk menghapus filternya.
    setSelectedDocumentType((currentType) =>
      currentType === documentType ? "" : documentType
    );
    setCurrentPage(1);
    setIsTypeFilterOpen(false);
  };

  const handleEditDraft = (draft) => {
    navigate(`/draft-saya/${draft.id}/edit`);
  };

  const handleConfirmDelete = async () => {
    if (!draftToDelete) return;

    const deletedTitle =
      draftToDelete.title || draftToDelete.jobName || "Draft";

    try {
      await onDeleteDocument(draftToDelete.id);
    } catch (error) {
      setFeedback({ title: "Gagal menghapus draft", description: error.message, variant: "error" });
      return;
    }

    setDraftToDelete(null);
    setCurrentPage(1);
    setFeedback({
      title: "Draft berhasil dihapus",
      description: `${deletedTitle} sudah dihapus dari daftar draft.`,
      variant: "success",
    });
  };

  return (
    <>
      <section className="mx-auto w-full max-w-6xl px-5 py-10 lg:px-8">
        <h1 className="text-2xl font-semibold text-black">Draft Saya</h1>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-[minmax(16rem,0.45fr)_minmax(0,1fr)]">
          <div className="relative">
            <button
              type="button"
              aria-expanded={isTypeFilterOpen}
              aria-controls="draft-document-type-menu"
              onClick={() => setIsTypeFilterOpen((isOpen) => !isOpen)}
              className="inline-flex min-h-10 w-full items-center justify-between gap-3 rounded-lg bg-emerald px-4 py-2 text-white"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <FileText size={20} aria-hidden="true" />
                <span className="truncate">
                  {selectedDocumentType || "Jenis Dokumen"}
                </span>
              </span>

              {isTypeFilterOpen ? (
                <ChevronUp size={20} aria-hidden="true" />
              ) : (
                <ChevronDown size={20} aria-hidden="true" />
              )}
            </button>

            {isTypeFilterOpen && (
              <div
                id="draft-document-type-menu"
                className="absolute left-0 top-full z-20 mt-3 w-full rounded-lg bg-white p-5 shadow-lg ring-1 ring-black/10"
              >
                <p className="font-semibold text-black">Pilih berdasarkan</p>

                <div className="mt-5 flex max-h-80 flex-col items-start gap-5 overflow-y-auto">
                  {documentTypeOptions.map((documentType) => (
                    <FilterButton
                      key={documentType.document_type_id}
                      label={documentType.document_type_name}
                      active={String(selectedDocumentType) === String(documentType.document_type_id)}
                      onClick={() =>
                        handleDocumentTypeSelect(String(documentType.document_type_id))
                      }
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="min-w-0">
            <SearchBar
              value={searchTerm}
              onChange={handleSearchChange}
              placeholder="Cari..."
            />
          </div>
        </div>

        {error && <p role="alert" className="mb-4 text-sm text-red">{error}</p>}
        <div className="mt-8">
          {isLoading ? <p role="status" className="py-6 text-center text-emerald">Memuat draft...</p> : <DocumentList
            documents={pageDrafts}
            onEdit={handleEditDraft}
            onDelete={setDraftToDelete}
            emptyMessage={!searchTerm && !selectedDocumentType && pagination?.totalItems === 0 ? "Belum ada draft yang dibuat." : "Belum ada draft yang cocok dengan pencarian atau filter."}
          />}
        </div>

        {totalPages > 1 && (
          <Pagination
            currentPage={safeCurrentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        )}
      </section>

      <ConfirmDelete
        isOpen={Boolean(draftToDelete)}
        itemType="draft"
        itemName={
          draftToDelete?.title || draftToDelete?.jobName || ""
        }
        onCancel={() => setDraftToDelete(null)}
        onConfirm={handleConfirmDelete}
      />

      <PopUpFeedback
        isOpen={Boolean(feedback)}
        title={feedback?.title || ""}
        description={feedback?.description || ""}
        variant={feedback?.variant || "success"}
        onClose={() => setFeedback(null)}
      />
    </>
  );
}

export default DraftsPage;
