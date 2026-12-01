import pool from "../config/database.js";
import { enqueueStorageCleanupJobs } from "./storageCleanupRepository.js";
import { getAttachmentBucket } from "../config/supabaseStorage.js";

export async function isDocumentTypeAvailableForTeam(documentTypeId, teamId) {
  const result = await pool.query(
    `SELECT 1
       FROM team_document_type
      WHERE document_type_id = $1 AND team_id = $2
      LIMIT 1`,
    [documentTypeId, teamId]
  );
  return result.rowCount > 0;
}

export async function createDraft({ createdBy, document }) {
  const result = await pool.query(
    `INSERT INTO document (
       document_type_id, created_by, job_name, document_number,
       work_execution, work_unit, contract_date, work_date,
       value_before_tax, value_after_tax, status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'DRAFT')
     RETURNING document_id, document_type_id, created_by, job_name,
               document_number, work_execution, work_unit, contract_date,
               work_date, value_before_tax, value_after_tax, status,
               created_at, updated_at`,
    [
      document.document_type_id,
      createdBy,
      document.job_name,
      document.document_number,
      document.work_execution,
      document.work_unit,
      document.contract_date,
      document.work_date,
      document.value_before_tax,
      document.value_after_tax,
    ]
  );
  return result.rows[0];
}

export async function findDraftsByOwner({ userId, search = "", documentTypeId = null, page = 1, limit = 10 }) {
  const values = [userId];
  const conditions = ["document.created_by = $1", "document.status = 'DRAFT'"];
  if (documentTypeId !== null) {
    values.push(documentTypeId);
    conditions.push(`document.document_type_id = $${values.length}`);
  }
  if (search) {
    values.push(search.toLowerCase());
    conditions.push(`POSITION($${values.length} IN LOWER(CONCAT_WS(' ', document.job_name, document.document_number, document_type.document_type_name))) > 0`);
  }
  const whereClause = conditions.join(" AND ");
  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total_items
       FROM document
       LEFT JOIN document_type ON document_type.document_type_id = document.document_type_id
      WHERE ${whereClause}`,
    values
  );
  const offset = (page - 1) * limit;
  const result = await pool.query(
      `SELECT document.document_id, document.document_type_id,
            document_type.document_type_name, document.job_name,
            document.document_number, document.work_execution,
            document.work_unit, document.contract_date, document.work_date,
            document.value_before_tax, document.value_after_tax,
            document.status, document.created_at, document.updated_at
       FROM document
       LEFT JOIN document_type
         ON document_type.document_type_id = document.document_type_id
      WHERE ${whereClause}
      ORDER BY document.updated_at DESC, document.document_id DESC
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, limit, offset]
  );
  const totalItems = countResult.rows[0].total_items;
  return { items: result.rows, pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } };
}

export async function findDraftByIdAndOwner(documentId, userId) {
  const result = await pool.query(
    `SELECT document.document_id, document.document_type_id,
            document.created_by,
            document_type.document_type_name, document.job_name,
            document.document_number, document.work_execution,
            document.work_unit, document.contract_date, document.work_date,
            document.value_before_tax, document.value_after_tax,
            document.status, document.created_at, document.updated_at
       FROM document
       LEFT JOIN document_type
         ON document_type.document_type_id = document.document_type_id
      WHERE document.document_id = $1
        AND document.created_by = $2
        AND document.status = 'DRAFT'
      LIMIT 1`,
    [documentId, userId]
  );
  return result.rows[0] ?? null;
}

export async function findDraftForAttachment(documentId, userId) {
  const result = await pool.query(
    `SELECT document_id, created_by, status
       FROM document
      WHERE document_id = $1
        AND created_by = $2
        AND status = 'DRAFT'
      LIMIT 1`,
    [documentId, userId]
  );
  return result.rows[0] ?? null;
}

export async function findOwnedDocumentForAttachment(documentId, userId) {
  const result = await pool.query(
    `SELECT document_id, created_by, status FROM document
      WHERE document_id = $1 AND created_by = $2 AND status IN ('DRAFT', 'PUBLISHED')
      LIMIT 1`,
    [documentId, userId]
  );
  return result.rows[0] ?? null;
}

export async function findDocumentForViewer(documentId, userId, teamId) {
  const result = await pool.query(
    `SELECT document.document_id, document.document_type_id,
            document_type.document_type_name, document.created_by,
            document.job_name, document.document_number,
            document.work_execution, document.work_unit,
            document.contract_date, document.work_date,
            document.value_before_tax, document.value_after_tax,
            document.status, document.created_at, document.updated_at,
            document.published_at, uploader.team_id AS uploader_team_id,
            uploader_team.team_name AS uploader_team_name,
            uploader.user_name AS uploader_user_name
       FROM document
       JOIN users AS uploader ON uploader.user_id = document.created_by
       JOIN team AS uploader_team ON uploader_team.team_id = uploader.team_id
       LEFT JOIN document_type
         ON document_type.document_type_id = document.document_type_id
      WHERE document.document_id = $1
        AND (
          document.created_by = $2
          OR (document.status = 'PUBLISHED' AND uploader.team_id <> $3)
        )
      LIMIT 1`,
    [documentId, userId, teamId]
  );
  return result.rows[0] ?? null;
}

export async function findDocumentByIdAndOwner(documentId, userId) {
  const result = await pool.query(
    `SELECT document_id, document_type_id, created_by, job_name,
            document_number, work_execution, work_unit, contract_date,
            work_date, value_before_tax, value_after_tax, status,
            created_at, updated_at, published_at
       FROM document
      WHERE document_id = $1 AND created_by = $2
      LIMIT 1`,
    [documentId, userId]
  );
  return result.rows[0] ?? null;
}

export async function findAttachmentsByDocumentId(documentId) {
  const result = await pool.query(
    `SELECT file_attachment_id, document_id, file_name, mime_type,
            file_size, created_at
       FROM file_attachment
      WHERE document_id = $1
      ORDER BY file_attachment_id`,
    [documentId]
  );
  return result.rows;
}

export async function findAttachmentById(documentId, attachmentId) {
  const result = await pool.query(
    `SELECT file_attachment_id, document_id, file_name, storage_key,
            mime_type, file_size, created_at
       FROM file_attachment
      WHERE document_id = $1 AND file_attachment_id = $2
      LIMIT 1`,
    [documentId, attachmentId]
  );
  return result.rows[0] ?? null;
}

export async function updateDocumentByOwner(documentId, userId, document) {
  const result = await pool.query(
    `UPDATE document
        SET document_type_id = $3,
            job_name = $4,
            document_number = $5,
            work_execution = $6,
            work_unit = $7,
            contract_date = $8,
            work_date = $9,
            value_before_tax = $10,
            value_after_tax = $11
      WHERE document_id = $1 AND created_by = $2
      RETURNING document_id, document_type_id, created_by, job_name,
                document_number, work_execution, work_unit, contract_date,
                work_date, value_before_tax, value_after_tax, status,
                created_at, updated_at, published_at`,
    [
      documentId,
      userId,
      document.document_type_id,
      document.job_name,
      document.document_number,
      document.work_execution,
      document.work_unit,
      document.contract_date,
      document.work_date,
      document.value_before_tax,
      document.value_after_tax,
    ]
  );
  return result.rows[0] ?? null;
}

export async function deleteDocumentByOwner(documentId, userId, databasePool = pool) {
  const client = await databasePool.connect();
  let storageKeys = [];
  try {
    await client.query("BEGIN");
    const documentResult = await client.query(
      `SELECT document_id FROM document
        WHERE document_id = $1 AND created_by = $2
        FOR UPDATE`,
      [documentId, userId]
    );
    if (documentResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    const attachmentResult = await client.query(
      `SELECT file_attachment_id, storage_key
         FROM file_attachment WHERE document_id = $1
        ORDER BY file_attachment_id FOR UPDATE`,
      [documentId]
    );
    storageKeys = attachmentResult.rows.map((row) => row.storage_key);
    const enqueueResult = await enqueueStorageCleanupJobs(attachmentResult.rows.map((row) => ({
      bucket: getAttachmentBucket(),
      storageKey: row.storage_key,
      source: "DOCUMENT_DELETE",
      documentId,
      fileAttachmentId: row.file_attachment_id,
    })), client);
    await client.query(
      "DELETE FROM document WHERE document_id = $1 AND created_by = $2",
      [documentId, userId]
    );
    await client.query("COMMIT");
    return {
      documentId,
      storageKeys,
      cleanupJobsQueued: enqueueResult.created.length + enqueueResult.reactivated.length,
      cleanupJobsCreated: enqueueResult.created.length,
      cleanupJobsReactivated: enqueueResult.reactivated.length,
      cleanupJobsAlreadyAvailable: enqueueResult.alreadyAvailable.length,
    };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Database rollback failed during document and Storage deletion:", {
        documentId,
        keys: storageKeys,
        error: rollbackError.message,
        originalError: error.message,
      });
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function countAttachmentsForDocument(documentId) {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS attachment_count
       FROM file_attachment
      WHERE document_id = $1`,
    [documentId]
  );
  return result.rows[0].attachment_count;
}

export async function publishDraftByOwner(documentId, userId) {
  const result = await pool.query(
    `WITH published AS (
      UPDATE document
        SET status = 'PUBLISHED',
            published_at = CURRENT_TIMESTAMP
      WHERE document_id = $1
        AND created_by = $2
        AND status = 'DRAFT'
        AND document_type_id IS NOT NULL
        AND NULLIF(BTRIM(job_name), '') IS NOT NULL
        AND NULLIF(BTRIM(document_number), '') IS NOT NULL
        AND NULLIF(BTRIM(work_execution), '') IS NOT NULL
        AND NULLIF(BTRIM(work_unit), '') IS NOT NULL
        AND contract_date IS NOT NULL
        AND work_date IS NOT NULL
        AND EXISTS (
          SELECT 1
            FROM file_attachment
           WHERE file_attachment.document_id = document.document_id
        )
      RETURNING document_id, document_type_id, created_by, job_name,
                document_number, work_execution, work_unit, contract_date,
                work_date, value_before_tax, value_after_tax, status,
                created_at, updated_at, published_at
      ), created_notifications AS (
        INSERT INTO notification (recipient_user_id, document_id)
        SELECT recipient.user_id, published.document_id
          FROM published
          JOIN users AS publisher ON publisher.user_id = published.created_by
          CROSS JOIN users AS recipient
         WHERE recipient.team_id <> publisher.team_id
        ON CONFLICT (recipient_user_id, document_id) DO NOTHING
        RETURNING notification_id
      )
      SELECT * FROM published`,
    [documentId, userId]
  );
  return result.rows[0] ?? null;
}

function buildPublishedArchiveConditions({ scope, userId, excludedTeamId, teamId, search, documentTypeId }) {
  const values = [scope === "mine" ? userId : excludedTeamId];
  const conditions = ["document.status = 'PUBLISHED'"];

  if (scope === "mine") {
    conditions.push(`document.created_by = $${values.length}`);
  } else {
    conditions.push(`uploader.team_id <> $${values.length}`);
  }

  if (scope === "company" && teamId !== null) {
    values.push(teamId);
    conditions.push(`uploader.team_id = $${values.length}`);
  }

  if (documentTypeId !== null) {
    values.push(documentTypeId);
    conditions.push(`document.document_type_id = $${values.length}`);
  }

  if (search) {
    values.push(search.toLowerCase());
    const searchParameter = `$${values.length}`;
    const searchableFields = [
      "document.job_name",
      "document.document_number",
      "document_type.document_type_name",
    ];
    if (scope === "company") searchableFields.push("uploader_team.team_name");

    conditions.push(`POSITION(
      ${searchParameter} IN LOWER(CONCAT_WS(' ', ${searchableFields.join(", ")}))
    ) > 0`);
  }

  return { values, whereClause: conditions.join(" AND ") };
}

const PUBLISHED_ARCHIVE_JOINS = `
  FROM document
  JOIN users AS uploader ON uploader.user_id = document.created_by
  JOIN team AS uploader_team ON uploader_team.team_id = uploader.team_id
  LEFT JOIN document_type
    ON document_type.document_type_id = document.document_type_id`;

export async function findMyPublishedArchives({ userId, search, documentTypeId, page, limit }) {
  return findPublishedArchives({
    scope: "mine", userId, search, documentTypeId, page, limit,
  });
}

export async function findCompanyPublishedArchives({ userId, excludedTeamId, teamId, search, documentTypeId, page, limit }) {
  return findPublishedArchives({
    scope: "company", userId, excludedTeamId, teamId, search, documentTypeId, page, limit,
  });
}

async function findPublishedArchives({ scope, userId, excludedTeamId, teamId = null, search, documentTypeId, page, limit }) {
  const { values, whereClause } = buildPublishedArchiveConditions({
    scope, userId, excludedTeamId, teamId, search, documentTypeId,
  });
  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total_items
       ${PUBLISHED_ARCHIVE_JOINS}
      WHERE ${whereClause}`,
    values
  );

  const offset = (page - 1) * limit;
  const pageValues = [...values, limit, offset];
  const documentResult = await pool.query(
    `SELECT document.document_id, document.document_type_id,
            document_type.document_type_name, document.created_by,
            document.job_name, document.document_number,
            document.work_execution, document.work_unit,
            document.contract_date, document.work_date,
            document.value_before_tax, document.value_after_tax,
            document.status, document.created_at, document.updated_at,
            document.published_at, uploader.team_id AS uploader_team_id,
            uploader_team.team_name AS uploader_team_name,
            uploader.user_name AS uploader_user_name,
            (SELECT COUNT(*)::int FROM file_attachment
              WHERE file_attachment.document_id = document.document_id) AS attachment_count
       ${PUBLISHED_ARCHIVE_JOINS}
      WHERE ${whereClause}
      ORDER BY document.published_at DESC, document.document_id DESC
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    pageValues
  );

  const totalItems = countResult.rows[0].total_items;
  return {
    items: documentResult.rows,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
    },
  };
}
