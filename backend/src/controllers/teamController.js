import {
  getAllTeams,
  getDocumentTypesForTeam,
} from "../services/teamService.js";
import { parseTeamId } from "../validators/teamValidator.js";

export async function getTeams(request, response) {
  try {
    const teams = await getAllTeams();

    return response.status(200).json({
      status: "ok",
      data: teams,
    });
  } catch (error) {
    console.error("Failed to fetch teams:", error);

    return response.status(500).json({
      status: "error",
      message: "Daftar tim gagal diambil.",
    });
  }
}

export async function getDocumentTypes(request, response) {
  const teamId = parseTeamId(request.query.teamId);

  if (teamId === null) {
    return response.status(400).json({
      status: "error",
      message: "Query teamId wajib berupa bilangan bulat positif.",
    });
  }

  try {
    const rows = await getDocumentTypesForTeam(teamId);

    if (rows.length === 0) {
      return response.status(404).json({
        status: "error",
        message: "Tim tidak ditemukan.",
      });
    }

    const team = {
      team_id: rows[0].team_id,
      team_name: rows[0].team_name,
    };

    const documentTypes = rows
      .filter((row) => row.document_type_id !== null)
      .map((row) => ({
        document_type_id: row.document_type_id,
        document_type_name: row.document_type_name,
      }));

    return response.status(200).json({
      status: "ok",
      team,
      data: documentTypes,
    });
  } catch (error) {
    console.error("Failed to fetch document types:", error);

    return response.status(500).json({
      status: "error",
      message: "Daftar jenis dokumen gagal diambil.",
    });
  }
}
