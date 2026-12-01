import pool from "../config/database.js";

export async function findAllTeams() {
  const teamResult = await pool.query(
    "SELECT team_id, team_name FROM team ORDER BY team_id"
  );

  return teamResult.rows;
}

export async function findDocumentTypes(teamId) {
  const documentTypeResult = await pool.query(
    `SELECT
        team.team_id,
        team.team_name,
        document_type.document_type_id,
        document_type.document_type_name
      FROM team
      LEFT JOIN team_document_type
        ON team_document_type.team_id = team.team_id
      LEFT JOIN document_type
        ON document_type.document_type_id = team_document_type.document_type_id
      WHERE team.team_id = $1
      ORDER BY document_type.document_type_name`,
    [teamId]
  );

  return documentTypeResult.rows;
}
