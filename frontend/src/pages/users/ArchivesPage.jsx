import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, ChevronUp, FileText, Plus } from "lucide-react";
import Button from "../../components/ui/Button";
import FilterButton from "../../components/ui/FilterButton";
import SearchBar from "../../components/ui/SearchBar";
import DocumentList from "../../components/documents/DocumentList";
import Pagination from "../../components/ui/Pagination";
import PopUpFeedback from "../../components/common/PopUpFeedback";
import ConfirmDelete from "../../components/common/ConfirmDelete";
import useArchiveList from "../../hooks/useArchiveList";

const PAGE_SIZE = 10;

function ArchivesPage({ documentTypeOptions = [], onDeleteDocument }) {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDocumentType, setSelectedDocumentType] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [isTypeFilterOpen, setIsTypeFilterOpen] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const { documents, pagination, isLoading, error } = useArchiveList("mine", {
    search: searchTerm, page: currentPage, limit: PAGE_SIZE, documentTypeId: selectedDocumentType,
  });
  const totalPages = Math.max(1, pagination?.totalPages || 1);

  const handleDelete = async () => {
    if (!documentToDelete) return;
    const title = documentToDelete.title || documentToDelete.jobName || "Arsip";
    try {
      await onDeleteDocument(documentToDelete.id);
      setDocumentToDelete(null);
      setCurrentPage(1);
      setFeedback({ title: "Arsip berhasil dihapus", description: `${title} sudah dihapus dari daftar arsip.`, variant: "success" });
    } catch (deleteError) {
      setFeedback({ title: "Gagal menghapus arsip", description: deleteError.message, variant: "error" });
    }
  };

  const emptyMessage = !searchTerm && !selectedDocumentType && pagination?.totalItems === 0
    ? "Belum ada arsip yang dibuat."
    : "Belum ada arsip yang cocok dengan pencarian atau filter.";

  return <>
    <section className="mx-auto w-full max-w-5xl px-5 py-10 lg:px-5">
      <h1 className="text-xl font-semibold text-emerald">Arsip Saya</h1>
      <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-[auto_auto_minmax(0,1fr)] md:items-start">
        <Button type="button" onClick={() => navigate("/arsip-saya/buat")} className="w-full md:w-auto"><Plus size={15} aria-hidden="true" />Buat Arsip</Button>
        <div className="relative">
          <button type="button" aria-expanded={isTypeFilterOpen} onClick={() => setIsTypeFilterOpen((open) => !open)} className="inline-flex min-h-10 w-full items-center justify-between gap-3 rounded-lg bg-emerald px-7 py-2 text-white md:min-w-64">
            <span className="inline-flex min-w-0 items-center gap-2"><FileText size={15} aria-hidden="true" /><span className="truncate">{documentTypeOptions.find((item) => String(item.document_type_id) === String(selectedDocumentType))?.document_type_name || "Jenis Dokumen"}</span></span>
            {isTypeFilterOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
          {isTypeFilterOpen && <div className="absolute left-0 top-full z-20 mt-3 w-full rounded-lg bg-white p-5 shadow-lg ring-1 ring-black/10 md:min-w-72">
            <p className="font-semibold text-black">Pilih berdasarkan</p>
            <div className="mt-5 flex flex-col items-start gap-5">{documentTypeOptions.map((type) => <FilterButton key={type.document_type_id} label={type.document_type_name} active={String(selectedDocumentType) === String(type.document_type_id)} onClick={() => { setSelectedDocumentType((current) => String(current) === String(type.document_type_id) ? "" : String(type.document_type_id)); setCurrentPage(1); setIsTypeFilterOpen(false); }} />)}</div>
          </div>}
        </div>
        <SearchBar value={searchTerm} onChange={(event) => { setSearchTerm(event.target.value); setCurrentPage(1); }} placeholder="Cari..." />
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-red">{error}</p>}
      {isLoading ? <p role="status" className="mt-8 py-6 text-center text-emerald">Memuat arsip...</p> : <div className="mt-8"><DocumentList documents={documents} onView={(doc) => navigate(`/arsip-saya/${doc.id}`)} onEdit={(doc) => navigate(`/arsip-saya/${doc.id}/edit`)} onDelete={setDocumentToDelete} emptyMessage={emptyMessage} /></div>}
      {totalPages > 1 && <Pagination currentPage={Math.min(currentPage, totalPages)} totalPages={totalPages} onPageChange={setCurrentPage} />}
    </section>
    <ConfirmDelete isOpen={Boolean(documentToDelete)} itemType="arsip" itemName={documentToDelete?.title || documentToDelete?.jobName || ""} onCancel={() => setDocumentToDelete(null)} onConfirm={handleDelete} />
    <PopUpFeedback isOpen={Boolean(feedback)} title={feedback?.title || ""} description={feedback?.description || ""} variant={feedback?.variant || "success"} onClose={() => setFeedback(null)} />
  </>;
}

export default ArchivesPage;
