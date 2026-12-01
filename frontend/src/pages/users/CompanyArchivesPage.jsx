import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronDown, ChevronUp, FileText, UserRound } from "lucide-react";
import DocumentList from "../../components/documents/DocumentList";
import FilterButton from "../../components/ui/FilterButton";
import Pagination from "../../components/ui/Pagination";
import SearchBar from "../../components/ui/SearchBar";
import useArchiveList from "../../hooks/useArchiveList";
import { fetchDocumentTypes } from "../../services/api";

const PAGE_SIZE = 10;

function CompanyArchivesPage({ user, teams = [] }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get("search") || "");
  const [selectedUploaderTeam, setSelectedUploaderTeam] = useState("");
  const [selectedDocumentType, setSelectedDocumentType] = useState("");
  const [openFilter, setOpenFilter] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [documentTypeOptions, setDocumentTypeOptions] = useState([]);
  const [typeError, setTypeError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all(teams.filter((team) => Number(team.team_id) !== user?.teamId).map((team) => fetchDocumentTypes(team.team_id)))
      .then((catalogs) => {
        if (active) setDocumentTypeOptions([...new Map(catalogs.flat().map((type) => [String(type.document_type_id), type])).values()]);
      })
      .catch((error) => { if (active) setTypeError(error.message); });
    return () => { active = false; };
  }, [teams, user?.teamId]);

  const uploaderOptions = teams.filter((team) => Number(team.team_id) !== user?.teamId);
  const selectedTeamId = uploaderOptions.find((team) => (team.label || team.team_name) === selectedUploaderTeam)?.team_id;
  const { documents, pagination, isLoading, error } = useArchiveList("company", {
    search: searchTerm, page: currentPage, limit: PAGE_SIZE,
    documentTypeId: selectedDocumentType, teamId: selectedTeamId,
  });
  const totalPages = Math.max(1, pagination?.totalPages || 1);
  const emptyMessage = !searchTerm && !selectedUploaderTeam && !selectedDocumentType && pagination?.totalItems === 0
    ? "Belum ada arsip yang dibuat."
    : "Belum ada arsip yang cocok dengan pencarian.";

  const toggleFilter = (name) => setOpenFilter((current) => current === name ? null : name);
  const changeTeam = (teamName) => {
    setSelectedUploaderTeam((current) => current === teamName ? "" : teamName);
    setCurrentPage(1);
    setOpenFilter(null);
  };
  const changeDocumentType = (documentTypeId) => {
    setSelectedDocumentType((current) => String(current) === String(documentTypeId) ? "" : String(documentTypeId));
    setCurrentPage(1);
    setOpenFilter(null);
  };

  return <section className="mx-auto w-full max-w-5xl px-5 py-10 lg:px-5">
    <h1 className="text-xl font-semibold text-emerald">Arsip Perusahaan</h1>
    <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-[auto_auto_minmax(0,1fr)] md:items-start">
      <div className="relative">
        <button type="button" aria-expanded={openFilter === "uploader"} onClick={() => toggleFilter("uploader")} className="inline-flex min-h-10 w-full items-center justify-between gap-3 rounded-lg bg-emerald px-7 py-2 text-white"><span className="inline-flex items-center gap-2"><UserRound size={15} />{selectedUploaderTeam || "Pengunggah"}</span>{openFilter === "uploader" ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</button>
        {openFilter === "uploader" && <div className="absolute left-0 top-full z-20 mt-3 w-full rounded-lg bg-white p-5 shadow-lg ring-1 ring-black/10"><p className="font-semibold text-black">Pilih berdasarkan</p><div className="mt-5 flex flex-col items-start gap-5">{uploaderOptions.map((team) => <FilterButton key={team.team_id} label={team.team_name} active={selectedUploaderTeam === team.team_name} onClick={() => changeTeam(team.team_name)} />)}</div></div>}
      </div>
      <div className="relative">
        <button type="button" aria-expanded={openFilter === "documentType"} onClick={() => toggleFilter("documentType")} className="inline-flex min-h-10 w-full items-center justify-between gap-3 rounded-lg bg-emerald px-4 py-2 text-white"><span className="inline-flex min-w-0 items-center gap-2"><FileText size={20} /><span className="truncate">{documentTypeOptions.find((type) => String(type.document_type_id) === String(selectedDocumentType))?.document_type_name || "Jenis Dokumen"}</span></span>{openFilter === "documentType" ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</button>
        {openFilter === "documentType" && <div className="absolute left-0 top-full z-20 mt-3 w-full rounded-lg bg-white p-5 shadow-lg ring-1 ring-black/10 md:w-80"><p className="font-semibold text-black">Pilih berdasarkan</p><div className="mt-5 flex max-h-80 flex-col items-start gap-5 overflow-y-auto">{documentTypeOptions.map((type) => <FilterButton key={type.document_type_id} label={type.document_type_name} active={String(selectedDocumentType) === String(type.document_type_id)} onClick={() => changeDocumentType(type.document_type_id)} />)}</div></div>}
      </div>
      <SearchBar value={searchTerm} onChange={(event) => { setSearchTerm(event.target.value); setCurrentPage(1); }} placeholder="Cari..." />
    </div>
    {(error || typeError) && <p role="alert" className="mt-4 text-sm text-red">{error || typeError}</p>}
    {isLoading ? <p role="status" className="mt-8 py-6 text-center text-emerald">Memuat arsip...</p> : <div className="mt-8"><DocumentList documents={documents} onView={(document) => navigate(`/arsip-perusahaan/${document.id}`)} emptyMessage={emptyMessage} /></div>}
    {totalPages > 1 && <Pagination currentPage={Math.min(currentPage, totalPages)} totalPages={totalPages} onPageChange={setCurrentPage} />}
  </section>;
}

export default CompanyArchivesPage;
