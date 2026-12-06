import { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "./components/layout/AppLayout";
import HomePage from "./pages/users/HomePage";
import CompanyArchivesPage from "./pages/users/CompanyArchivesPage";
import ArchivesPage from "./pages/users/ArchivesPage";
import CreateDocumentPage from "./pages/users/CreateDocumentPage";
import DetailArchivePage from "./pages/users/DetailArchivePage";
import DraftsPage from "./pages/users/DraftsPage";
import EditDocumentPage from "./pages/users/EditDocumentPage";
import LoginPage from "./pages/auth/LoginPage";
import SignupPage from "./pages/auth/SignupPage";
import { apiRequest, documentPayload, fetchDashboard, fetchDocumentList, fetchDocumentTypes, normalizeUser, uploadAttachments } from "./services/api";

function App() {
  const [user, setUser] = useState(null);
  const [teams, setTeams] = useState([]);
  const [isTeamsLoading, setIsTeamsLoading] = useState(true);
  const [teamsError, setTeamsError] = useState("");
  const [documentTypeOptions, setDocumentTypeOptions] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [dataError, setDataError] = useState("");
  const [draftRefreshKey, setDraftRefreshKey] = useState(0);
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);
  const [dashboardState, setDashboardState] = useState({ data: null, isLoading: false, error: "" });

  const loadTeams = useCallback(async () => {
    setIsTeamsLoading(true);
    setTeamsError("");
    try {
      const response = await apiRequest("/api/teams");
      setTeams(response.data.map((team) => ({ value: String(team.team_id), label: team.team_name, ...team })));
    } catch (error) {
      setTeams([]);
      setTeamsError(error.message || "Daftar tim gagal dimuat.");
    } finally {
      setIsTeamsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => { if (active) loadTeams(); });
    apiRequest("/api/auth/me")
      .then((response) => { if (active) setUser(normalizeUser(response?.data)); })
      .catch((error) => { if (active) setDataError(error.message); })
      .finally(() => { if (active) setIsAuthLoading(false); });
    return () => { active = false; };
  }, [loadTeams]);

  const refreshDocuments = useCallback(async () => {
    if (!user) return;
    setIsDataLoading(true);
    setDataError("");
    try {
      const [mine, company] = await Promise.all([
        fetchAllArchives("mine"), fetchAllArchives("company"),
      ]);
      setDocuments([...mine, ...company]);
    } catch (error) {
      setDataError(error.message);
      throw error;
    } finally { setIsDataLoading(false); }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const loadTimer = window.setTimeout(() => refreshDocuments().catch(() => {}), 0);
    fetchDocumentTypes(user.teamId).then(setDocumentTypeOptions).catch((error) => setDataError(error.message));
    return () => window.clearTimeout(loadTimer);
  }, [user, refreshDocuments]);

  useEffect(() => {
    if (!user) return undefined;

    let active = true;
    fetchDashboard()
      .then((data) => {
        if (active) setDashboardState({ data, error: "" });
      })
      .catch((error) => {
        if (active) setDashboardState({ data: null, error: error.message });
      });

    return () => { active = false; };
  }, [user, dashboardRefreshKey]);

  const handleLogin = async ({ username, password, team }) => {
    const result = await apiRequest("/api/auth/login", {
      method: "POST", body: JSON.stringify({ username, password, teamId: Number(team) }),
    });
    setDashboardState({ data: null, error: "" });
    setUser(normalizeUser(result.data));
    return true;
  };

  const handleSignup = async ({ username, email, password, team }) => {
    await apiRequest("/api/auth/signup", {
      method: "POST", body: JSON.stringify({ username, email, password, teamId: Number(team) }),
    });
    return true;
  };

  const handleLogout = async () => {
    await apiRequest("/api/auth/logout", { method: "POST" });
    setUser(null);
    setDocuments([]);
    setDashboardState({ data: null, error: "" });
  };

  const saveDocument = async (formData, status) => {
    const result = await apiRequest("/api/documents/drafts", {
      method: "POST", body: JSON.stringify(documentPayload(formData)),
    });
    const id = result.data.document_id;
    try {
      await uploadAttachments(id, formData.files || (formData.file instanceof File ? [formData.file] : []));
      if (status === "PUBLISHED") await apiRequest(`/api/documents/drafts/${id}/publish`, { method: "POST" });
      await refreshDocuments();
      if (status === "PUBLISHED") setDashboardRefreshKey((version) => version + 1);
      return result.data;
    } catch (error) {
      await refreshDocuments().catch(() => {});
      throw error;
    }
  };

  const updateDocument = async (document, status) => {
    const id = document.id;
    await apiRequest(`/api/documents/${id}`, {
      method: "PATCH", body: JSON.stringify(documentPayload(document)),
    });
    const newFiles = document.files || (document.file instanceof File ? [document.file] : []);
    if (newFiles.length) await uploadAttachments(id, newFiles, { isDraft: document.status === "DRAFT" });
    if (status === "PUBLISHED" && document.status === "DRAFT") {
      await apiRequest(`/api/documents/drafts/${id}/publish`, { method: "POST" });
    }
    await refreshDocuments();
    setDraftRefreshKey((version) => version + 1);
    if (document.status === "PUBLISHED" || status === "PUBLISHED") {
      setDashboardRefreshKey((version) => version + 1);
    }
  };

  const deleteDocument = async (documentId) => {
    await apiRequest(`/api/documents/${documentId}`, { method: "DELETE" });
    await refreshDocuments();
    setDraftRefreshKey((version) => version + 1);
    setDashboardRefreshKey((version) => version + 1);
  };

  const protectedPage = (element) => isAuthLoading
    ? <p className="p-8 text-center text-emerald">Memeriksa sesi...</p>
    : user ? element : <Navigate to="/login" replace />;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="login" element={user ? <Navigate to="/home" replace /> : <LoginPage teams={teams} isTeamsLoading={isTeamsLoading} teamsError={teamsError} onRetryTeams={loadTeams} onLogin={handleLogin} />} />
        <Route path="signup" element={user ? <Navigate to="/home" replace /> : <SignupPage teams={teams} isTeamsLoading={isTeamsLoading} teamsError={teamsError} onRetryTeams={loadTeams} onSignup={handleSignup} />} />
        <Route element={protectedPage(<AppLayout user={user} onLogout={handleLogout} />)}>
          <Route index element={<Navigate to="/home" replace />} />
          <Route path="home" element={<HomePage user={user} dashboard={dashboardState.data} isLoading={!dashboardState.data && !dashboardState.error} error={dashboardState.error} />} />
          <Route path="arsip-perusahaan" element={<CompanyArchivesPage user={user} teams={teams} documents={documents} isLoading={isDataLoading} error={dataError} />} />
          <Route path="arsip-perusahaan/:documentId" element={<DetailArchivePage />} />
          <Route path="arsip-saya" element={<ArchivesPage user={user} documents={documents} documentTypeOptions={documentTypeOptions} isLoading={isDataLoading} error={dataError} onDeleteDocument={deleteDocument} />} />
          <Route path="arsip-saya/buat" element={<CreateDocumentPage user={user} documentTypeOptions={documentTypeOptions} onSaveDocument={saveDocument} />} />
          <Route path="arsip-saya/:documentId" element={<DetailArchivePage />} />
          <Route path="arsip-saya/:documentId/edit" element={<EditDocumentPage mode="archive" user={user} documentTypeOptions={documentTypeOptions} onUpdateDocument={updateDocument} />} />
          <Route path="draft-saya" element={<DraftsPage refreshKey={draftRefreshKey} documentTypeOptions={documentTypeOptions} onDeleteDocument={deleteDocument} />} />
          <Route path="draft-saya/:documentId/edit" element={<EditDocumentPage mode="draft" user={user} documentTypeOptions={documentTypeOptions} onUpdateDocument={updateDocument} />} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

async function fetchAllArchives(kind) {
  const first = await fetchDocumentList(kind, { page: 1, limit: 50 });
  const items = [...first.data];
  for (let page = 2; page <= first.pagination.totalPages; page += 1) {
    const next = await fetchDocumentList(kind, { page, limit: 50 });
    items.push(...next.data);
  }
  return items;
}

export default App;
