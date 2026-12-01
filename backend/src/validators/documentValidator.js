const TEXT_FIELDS = {
  job_name: 255,
  document_number: 150,
  work_execution: 255,
  work_unit: 150,
};

function invalid(message) {
  return { isValid: false, message };
}

function parseOptionalText(value, fieldName, maxLength) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return { error: `${fieldName} harus berupa teks.` };
  const normalized = value.trim();
  if (normalized.length > maxLength) return { error: `${fieldName} maksimal ${maxLength} karakter.` };
  return normalized || null;
}

function parseOptionalDate(value, fieldName) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) {
    return { error: `${fieldName} harus menggunakan format YYYY-MM-DD.` };
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return { error: `${fieldName} bukan tanggal yang valid.` };
  }
  return value;
}

function parseOptionalMoney(value, fieldName) {
  if (value === undefined || value === null || value === "") return null;
  const normalized = typeof value === "number" ? String(value) : value;
  if (typeof normalized !== "string" || !/^[0-9]{1,13}(?:\.[0-9]{1,2})?$/.test(normalized)) {
    return { error: `${fieldName} harus angka positif dengan maksimal 2 angka desimal.` };
  }
  return normalized;
}

export function validateCreateDraftInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return invalid("Data draft harus berupa object JSON.");
  }

  const data = {};
  for (const [fieldName, maxLength] of Object.entries(TEXT_FIELDS)) {
    const value = parseOptionalText(input[fieldName], fieldName, maxLength);
    if (value && typeof value === "object" && value.error) return invalid(value.error);
    data[fieldName] = value;
  }

  for (const [fieldName, label] of [["contract_date", "Tanggal kontrak"], ["work_date", "Tanggal pekerjaan"]]) {
    const value = parseOptionalDate(input[fieldName], label);
    if (value && typeof value === "object" && value.error) return invalid(value.error);
    data[fieldName] = value;
  }

  for (const [fieldName, label] of [["value_before_tax", "Nilai sebelum pajak"], ["value_after_tax", "Nilai setelah pajak"]]) {
    const value = parseOptionalMoney(input[fieldName], label);
    if (value && typeof value === "object" && value.error) return invalid(value.error);
    data[fieldName] = value;
  }

  const rawDocumentTypeId = input.document_type_id;
  if (rawDocumentTypeId === undefined || rawDocumentTypeId === null || rawDocumentTypeId === "") {
    data.document_type_id = null;
  } else {
    const documentTypeId = typeof rawDocumentTypeId === "number" ||
      (typeof rawDocumentTypeId === "string" && /^[1-9][0-9]*$/.test(rawDocumentTypeId))
      ? Number(rawDocumentTypeId) : NaN;
    if (!Number.isSafeInteger(documentTypeId) || documentTypeId < 1) {
      return invalid("document_type_id harus berupa bilangan bulat positif.");
    }
    data.document_type_id = documentTypeId;
  }

  return { isValid: true, data };
}

export function validateUpdateDocumentInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return invalid("Data perubahan harus berupa object JSON.");
  }

  const allowedFields = new Set([
    ...Object.keys(TEXT_FIELDS),
    "contract_date",
    "work_date",
    "value_before_tax",
    "value_after_tax",
    "document_type_id",
  ]);
  const unknownFields = Object.keys(input).filter((field) => !allowedFields.has(field));
  if (unknownFields.length > 0) {
    return invalid(`Field tidak dapat diubah: ${unknownFields.join(", ")}.`);
  }
  if (Object.keys(input).length === 0) {
    return invalid("Isi minimal satu field yang ingin diubah.");
  }

  const data = {};
  for (const [fieldName, maxLength] of Object.entries(TEXT_FIELDS)) {
    if (!(fieldName in input)) continue;
    const value = parseOptionalText(input[fieldName], fieldName, maxLength);
    if (value && typeof value === "object" && value.error) return invalid(value.error);
    data[fieldName] = value;
  }

  for (const [fieldName, label] of [["contract_date", "Tanggal kontrak"], ["work_date", "Tanggal pekerjaan"]]) {
    if (!(fieldName in input)) continue;
    const value = parseOptionalDate(input[fieldName], label);
    if (value && typeof value === "object" && value.error) return invalid(value.error);
    data[fieldName] = value;
  }

  for (const [fieldName, label] of [["value_before_tax", "Nilai sebelum pajak"], ["value_after_tax", "Nilai setelah pajak"]]) {
    if (!(fieldName in input)) continue;
    const value = parseOptionalMoney(input[fieldName], label);
    if (value && typeof value === "object" && value.error) return invalid(value.error);
    data[fieldName] = value;
  }

  if ("document_type_id" in input) {
    const rawDocumentTypeId = input.document_type_id;
    if (rawDocumentTypeId === null || rawDocumentTypeId === "") {
      data.document_type_id = null;
    } else {
      const documentTypeId = typeof rawDocumentTypeId === "number" ||
        (typeof rawDocumentTypeId === "string" && /^[1-9][0-9]*$/.test(rawDocumentTypeId))
        ? Number(rawDocumentTypeId) : NaN;
      if (!Number.isSafeInteger(documentTypeId) || documentTypeId < 1) {
        return invalid("document_type_id harus berupa bilangan bulat positif atau null.");
      }
      data.document_type_id = documentTypeId;
    }
  }

  return { isValid: true, data };
}

export function parseDocumentId(rawDocumentId) {
  const documentId = typeof rawDocumentId === "string" && /^[1-9][0-9]*$/.test(rawDocumentId)
    ? Number(rawDocumentId) : NaN;
  return Number.isSafeInteger(documentId) && documentId > 0 ? documentId : null;
}

function parsePositiveQueryInteger(value, defaultValue, fieldName, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined || value === "") return { value: defaultValue };
  if (typeof value !== "string" || !/^[1-9][0-9]*$/.test(value)) {
    return { error: `${fieldName} harus berupa bilangan bulat positif.` };
  }

  const parsedValue = Number(value);
  if (!Number.isSafeInteger(parsedValue) || parsedValue > maximum) {
    return { error: `${fieldName} melebihi batas yang diizinkan.` };
  }
  return { value: parsedValue };
}

export function validateArchiveListQuery(query, { allowTeamFilter = false } = {}) {
  const search = query.search ?? "";
  if (typeof search !== "string") {
    return invalid("Query search harus berupa teks.");
  }
  if (search.trim().length > 100) {
    return invalid("Query search maksimal 100 karakter.");
  }

  const page = parsePositiveQueryInteger(query.page, 1, "page");
  if (page.error) return invalid(page.error);

  const limit = parsePositiveQueryInteger(query.limit, 10, "limit", 50);
  if (limit.error) return invalid("Query limit harus bilangan bulat antara 1 dan 50.");

  const documentTypeId = parsePositiveQueryInteger(
    query.documentTypeId,
    null,
    "documentTypeId"
  );
  if (documentTypeId.error) return invalid(documentTypeId.error);

  let teamId = { value: null };
  if (allowTeamFilter) {
    teamId = parsePositiveQueryInteger(query.teamId, null, "teamId");
    if (teamId.error) return invalid(teamId.error);
  } else if (query.teamId !== undefined) {
    return invalid("Filter teamId hanya tersedia untuk Arsip Perusahaan.");
  }

  return {
    isValid: true,
    data: {
      search: search.trim(),
      page: page.value,
      limit: limit.value,
      documentTypeId: documentTypeId.value,
      teamId: teamId.value,
    },
  };
}

export function validateDraftListQuery(query) {
  const result = validateArchiveListQuery(query);
  if (!result.isValid) return result;
  return {
    ...result,
    data: {
      search: result.data.search,
      page: result.data.page,
      limit: result.data.limit,
      documentTypeId: result.data.documentTypeId,
    },
  };
}
