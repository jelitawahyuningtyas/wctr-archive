import pool from "../config/database.js";

export async function findNotificationsForUser(userId) {
  const result = await pool.query(
    `SELECT notification.notification_id, notification.document_id,
            notification.is_read, notification.created_at,
            document.job_name AS document_title, uploader.user_name AS uploader_user_name,
            uploader_team.team_name AS uploader_team_name
       FROM notification
       JOIN document ON document.document_id = notification.document_id
       JOIN users AS uploader ON uploader.user_id = document.created_by
       JOIN team AS uploader_team ON uploader_team.team_id = uploader.team_id
      WHERE notification.recipient_user_id = $1
        AND document.status = 'PUBLISHED'
      ORDER BY notification.created_at DESC, notification.notification_id DESC
      LIMIT 50`,
    [userId]
  );
  return result.rows;
}

export async function markNotificationReadForUser(notificationId, userId) {
  const result = await pool.query(
    `UPDATE notification
        SET is_read = TRUE
      WHERE notification_id = $1 AND recipient_user_id = $2
      RETURNING notification_id, is_read`,
    [notificationId, userId]
  );
  return result.rows[0] ?? null;
}
