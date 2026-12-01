BEGIN;

-- 1. Master tim.
CREATE TABLE team (
    team_id BIGSERIAL PRIMARY KEY,
    team_name VARCHAR(100) NOT NULL UNIQUE
);

-- 2. Akun pengguna.
CREATE TABLE users (
    user_id BIGSERIAL PRIMARY KEY,
    team_id BIGINT NOT NULL REFERENCES team(team_id),
    user_name VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Master jenis dokumen.
CREATE TABLE document_type (
    document_type_id BIGSERIAL PRIMARY KEY,
    document_type_name VARCHAR(150) NOT NULL UNIQUE
);

-- 4. Jenis dokumen yang tersedia untuk setiap tim.
CREATE TABLE team_document_type (
    team_id BIGINT NOT NULL REFERENCES team(team_id) ON DELETE CASCADE,
    document_type_id BIGINT NOT NULL REFERENCES document_type(document_type_id) ON DELETE CASCADE,
    PRIMARY KEY (team_id, document_type_id)
);

-- 5. Dokumen. Semua metadata boleh kosong selama statusnya DRAFT.
CREATE TABLE document (
    document_id BIGSERIAL PRIMARY KEY,
    document_type_id BIGINT REFERENCES document_type(document_type_id),
    created_by BIGINT NOT NULL REFERENCES users(user_id),
    job_name VARCHAR(255),
    document_number VARCHAR(150),
    work_execution VARCHAR(255),
    work_unit VARCHAR(150),
    contract_date DATE,
    work_date DATE,
    value_before_tax NUMERIC(15, 2),
    value_after_tax NUMERIC(15, 2),
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PUBLISHED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    published_at TIMESTAMPTZ,
    CHECK (
        status <> 'PUBLISHED'
        OR published_at IS NOT NULL
    )
);

-- 6. Metadata file. File fisiknya akan ditangani pada tahap upload/storage.
CREATE TABLE file_attachment (
    file_attachment_id BIGSERIAL PRIMARY KEY,
    document_id BIGINT NOT NULL REFERENCES document(document_id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    storage_key TEXT NOT NULL UNIQUE,
    mime_type VARCHAR(150) NOT NULL,
    file_size BIGINT NOT NULL CHECK (file_size >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Index yang akan dipakai oleh halaman daftar dokumen.
CREATE INDEX document_created_by_status_idx
    ON document (created_by, status);

CREATE INDEX document_status_published_at_idx
    ON document (status, published_at DESC);

CREATE INDEX file_attachment_document_id_idx
    ON file_attachment (document_id);

-- updated_at harus berubah setiap dokumen atau pengguna diubah.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER document_set_updated_at
BEFORE UPDATE ON document
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

COMMIT;
