BEGIN;

INSERT INTO team (team_name)
VALUES
    ('Pemasaran'),
    ('Produksi'),
    ('Keuangan')
ON CONFLICT (team_name) DO NOTHING;

INSERT INTO document_type (document_type_name)
VALUES
    ('RAB'),
    ('Surat Penawaran'),
    ('BA Klarifikasi'),
    ('BA Negosiasi'),
    ('Kontrak'),
    ('Dokumen Teknis'),
    ('Proposal Teknis'),
    ('Dokumen Pengujian'),
    ('Dokumen Penagihan'),
    ('Dokumen Pendukung Evidence'),
    ('Surat Permohonan Pembayaran'),
    ('Invoice'),
    ('Faktur Pajak'),
    ('Goods Receipt')
ON CONFLICT (document_type_name) DO NOTHING;

INSERT INTO team_document_type (team_id, document_type_id)
SELECT team.team_id, document_type.document_type_id
FROM(
    VALUES
        ('Pemasaran', 'RAB'),
        ('Pemasaran', 'Surat Penawaran'),
        ('Pemasaran', 'BA Klarifikasi'),
        ('Pemasaran', 'BA Negosiasi'),
        ('Pemasaran', 'Kontrak'),
        ('Produksi', 'Dokumen Teknis'),
        ('Produksi', 'Proposal Teknis'),
        ('Produksi', 'Dokumen Pengujian'),
        ('Produksi', 'Dokumen Penagihan'),
        ('Produksi', 'Dokumen Pendukung Evidence'),
        ('Keuangan', 'Surat Permohonan Pembayaran'),
        ('Keuangan', 'Invoice'),
        ('Keuangan', 'Faktur Pajak'),
        ('Keuangan', 'Goods Receipt')
) AS mapping(team_name, document_type_name)

JOIN team
    ON team.team_name = mapping.team_name

JOIN document_type
    ON document_type.document_type_name = mapping.document_type_name

ON CONFLICT (team_id, document_type_id) DO NOTHING;

COMMIT;