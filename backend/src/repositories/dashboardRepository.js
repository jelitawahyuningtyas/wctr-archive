import pool from "../config/database.js";

export async function findDashboardSummary(userTeamId) {
  const result = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE uploader.team_id = $1)::int AS own_team_count,
       COUNT(*) FILTER (WHERE uploader.team_id <> $1)::int AS other_teams_count,
       COUNT(*)::int AS total_count
     FROM document
     JOIN users AS uploader ON uploader.user_id = document.created_by
     WHERE document.status = 'PUBLISHED'`,
    [userTeamId]
  );

  return result.rows[0];
}

export async function findPublishedCountsByTeamAndDocumentType() {
  const result = await pool.query(
    `SELECT
       team.team_id,
       team.team_name,
       document_type.document_type_id,
       document_type.document_type_name,
       COUNT(document.document_id)::int AS archive_count
     FROM team
     LEFT JOIN team_document_type
       ON team_document_type.team_id = team.team_id
     LEFT JOIN document_type
       ON document_type.document_type_id = team_document_type.document_type_id
     LEFT JOIN users AS uploader
       ON uploader.team_id = team.team_id
     LEFT JOIN document
       ON document.created_by = uploader.user_id
      AND document.document_type_id = document_type.document_type_id
      AND document.status = 'PUBLISHED'
     GROUP BY
       team.team_id,
       team.team_name,
       document_type.document_type_id,
       document_type.document_type_name
     ORDER BY team.team_id, document_type.document_type_id`
  );

  return result.rows;
}

export async function findRecentPublishedArchives(limit = 6) {
  const result = await pool.query(
    `SELECT
       document.document_id,
       document.job_name,
       document.document_type_id,
       document_type.document_type_name,
       uploader.team_id,
       team.team_name,
       document.published_at
     FROM document
     JOIN users AS uploader ON uploader.user_id = document.created_by
     JOIN team ON team.team_id = uploader.team_id
     LEFT JOIN document_type
       ON document_type.document_type_id = document.document_type_id
     WHERE document.status = 'PUBLISHED'
     ORDER BY document.published_at DESC, document.document_id DESC
     LIMIT $1`,
    [limit]
  );

  return result.rows;
}
