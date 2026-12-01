BEGIN;

CREATE TABLE IF NOT EXISTS notification (
    notification_id BIGSERIAL PRIMARY KEY,
    recipient_user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    document_id BIGINT NOT NULL REFERENCES document(document_id) ON DELETE CASCADE,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (recipient_user_id, document_id)
);

CREATE INDEX IF NOT EXISTS notification_recipient_created_idx
    ON notification (recipient_user_id, created_at DESC);

-- Arsip yang sudah terbit sebelum fitur notifikasi juga terlihat oleh tim lain.
INSERT INTO notification (recipient_user_id, document_id)
SELECT recipient.user_id, document.document_id
  FROM document
  JOIN users AS publisher ON publisher.user_id = document.created_by
  CROSS JOIN users AS recipient
 WHERE document.status = 'PUBLISHED'
   AND recipient.team_id <> publisher.team_id
ON CONFLICT (recipient_user_id, document_id) DO NOTHING;

COMMIT;
