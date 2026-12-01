import pool from "../config/database.js";

export async function createAttachmentRecords(attachments) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const savedAttachments = [];

    for (const attachment of attachments) {
      const result = await client.query(
        `INSERT INTO file_attachment (
           document_id, file_name, storage_key, mime_type, file_size
         ) VALUES ($1, $2, $3, $4, $5)
         RETURNING file_attachment_id, document_id, file_name,
                   mime_type, file_size, created_at`,
        [
          attachment.documentId,
          attachment.fileName,
          attachment.storageKey,
          attachment.mimeType,
          attachment.fileSize,
        ]
      );
      savedAttachments.push(result.rows[0]);
    }

    await client.query("COMMIT");
    return savedAttachments;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function findAttachmentsByStorageKeys(storageKeys) {
  if (!storageKeys.length) return [];
  const result = await pool.query(
    `SELECT file_attachment_id, document_id, file_name, storage_key,
            mime_type, file_size, created_at
       FROM file_attachment
      WHERE storage_key = ANY($1::text[])`,
    [storageKeys]
  );
  return result.rows;
}
