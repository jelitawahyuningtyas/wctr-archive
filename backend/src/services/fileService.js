import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileTypeFromBuffer } from "file-type";
import yauzl from "yauzl";
import { createAttachmentRecords } from "../repositories/fileAttachmentRepository.js";
import { findAttachmentsByStorageKeys } from "../repositories/fileAttachmentRepository.js";
import { findAttachmentById } from "../repositories/documentRepository.js";
import { getAttachmentBucket, getSupabaseStorageClient } from "../config/supabaseStorage.js";
import { enqueueStorageCleanupJobs } from "../repositories/storageCleanupRepository.js";
import { createAttachmentUploadTicket, verifyAttachmentUploadTicket } from "./attachmentUploadToken.js";

let attachmentRecordWriter = createAttachmentRecords;
let attachmentLookup = findAttachmentById;
let cleanupJobEnqueuer = enqueueStorageCleanupJobs;
let attachmentKeyLookup = findAttachmentsByStorageKeys;

export function configureFileServiceForTests({ createRecords, findAttachment, enqueueCleanupJobs, findAttachmentsByKeys } = {}) {
  attachmentRecordWriter = createRecords || createAttachmentRecords;
  attachmentLookup = findAttachment || findAttachmentById;
  cleanupJobEnqueuer = enqueueCleanupJobs || enqueueStorageCleanupJobs;
  attachmentKeyLookup = findAttachmentsByKeys || findAttachmentsByStorageKeys;
}
const MAX_OOXML_ENTRIES = 10_000;
const MAX_OOXML_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;
const MAX_CONTENT_TYPES_BYTES = 256 * 1024;

const ALLOWED_TYPES = {
  ".pdf": { ext: "pdf", mime: "application/pdf" },
  ".doc": { ext: "doc", mime: "application/msword" },
  ".docx": {
    ext: "docx",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  ".xls": { ext: "xls", mime: "application/vnd.ms-excel" },
  ".xlsx": {
    ext: "xlsx",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  ".jpg": { ext: "jpg", mime: "image/jpeg" },
  ".jpeg": { ext: "jpeg", mime: "image/jpeg" },
  ".png": { ext: "png", mime: "image/png" },
};

const CFB_SIGNATURE = Buffer.from("D0CF11E0A1B11AE1", "hex");
const CFB_FREE_SECTOR = 0xffffffff;
const CFB_END_OF_CHAIN = 0xfffffffe;
const CFB_FAT_SECTOR = 0xfffffffd;
const CFB_DIFAT_SECTOR = 0xfffffffc;
const LEGACY_OFFICE_MACRO_PATTERN = /(?:^|[\\/])(?:macros?|_vba_project_cur|vba)$/i;

function createUploadError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function safeOriginalFileName(originalName) {
  const normalizedPath = String(originalName ?? "").replaceAll("\\", "/");
  const fileName = path.posix
    .basename(normalizedPath)
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();

  if (!fileName || fileName.length > 255) {
    throw createUploadError("Nama file kosong atau melebihi 255 karakter.");
  }
  return fileName;
}

function inspectOpenXml(buffer, format) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(
      buffer,
      // yauzl normalizes Windows-style separators found in some valid Office ZIPs.
      { lazyEntries: true, validateEntrySizes: true, strictFileNames: false },
      (openError, zipFile) => {
        if (openError || !zipFile) {
          reject(createUploadError("Isi file Office bukan paket DOCX/XLSX yang valid."));
          return;
        }

        const names = new Set();
        let entryCount = 0;
        let totalUncompressedBytes = 0;
        let contentTypesXml = null;
        let finished = false;

        const fail = (error) => {
          if (finished) return;
          finished = true;
          zipFile.close();
          reject(error.statusCode ? error : createUploadError("Paket DOCX/XLSX rusak atau tidak valid."));
        };

        zipFile.on("error", (error) => fail(error));
        zipFile.on("entry", (entry) => {
          entryCount += 1;
          totalUncompressedBytes += entry.uncompressedSize;
          names.add(entry.fileName);

          if (
            entryCount > MAX_OOXML_ENTRIES ||
            !Number.isFinite(entry.uncompressedSize) ||
            totalUncompressedBytes > MAX_OOXML_UNCOMPRESSED_BYTES
          ) {
            fail(createUploadError("Isi file Office melebihi batas keamanan."));
            return;
          }

          if (/vbaproject\.bin$/i.test(entry.fileName)) {
            fail(createUploadError("Dokumen Office bermakro tidak diizinkan."));
            return;
          }

          if (entry.fileName === "[Content_Types].xml") {
            if (entry.uncompressedSize > MAX_CONTENT_TYPES_BYTES) {
              fail(createUploadError("Metadata file Office tidak valid."));
              return;
            }

            zipFile.openReadStream(entry, (streamError, stream) => {
              if (streamError || !stream) {
                fail(createUploadError("Metadata file Office tidak dapat dibaca."));
                return;
              }

              const chunks = [];
              let byteCount = 0;
              stream.on("data", (chunk) => {
                byteCount += chunk.length;
                if (byteCount > MAX_CONTENT_TYPES_BYTES) {
                  stream.destroy();
                  fail(createUploadError("Metadata file Office terlalu besar."));
                  return;
                }
                chunks.push(chunk);
              });
              stream.on("error", (error) => fail(error));
              stream.on("end", () => {
                if (finished) return;
                contentTypesXml = Buffer.concat(chunks).toString("utf8");
                zipFile.readEntry();
              });
            });
            return;
          }

          zipFile.readEntry();
        });

        zipFile.on("end", () => {
          if (finished) return;
          const mainDocumentType = format === "docx"
            ? /wordprocessingml\.document\.main\+xml/i
            : /spreadsheetml\.sheet\.main\+xml/i;
          const hasMainFile = format === "docx"
            ? names.has("word/document.xml")
            : names.has("xl/workbook.xml");

          if (
            !contentTypesXml ||
            /macroEnabled/i.test(contentTypesXml) ||
            !mainDocumentType.test(contentTypesXml) ||
            !hasMainFile
          ) {
            fail(createUploadError("Isi file Office tidak cocok dengan ekstensi DOCX/XLSX atau mengandung macro."));
            return;
          }

          finished = true;
          resolve();
        });

        zipFile.readEntry();
      }
    );
  });
}

function readUInt32(buffer, offset) {
  if (offset < 0 || offset + 4 > buffer.length) {
    throw createUploadError("File Office lama rusak atau tidak valid.");
  }
  return buffer.readUInt32LE(offset);
}

function readCfbSector(buffer, sectorSize, sectorId) {
  const offset = (sectorId + 1) * sectorSize;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset + sectorSize > buffer.length) {
    throw createUploadError("File Office lama rusak atau tidak valid.");
  }
  return buffer.subarray(offset, offset + sectorSize);
}

function readCfbChain(buffer, sectorSize, allocationTable, firstSector, maxBytes) {
  const sectors = [];
  const visited = new Set();
  let sectorId = firstSector;
  let totalBytes = 0;

  while (sectorId !== CFB_END_OF_CHAIN) {
    if (
      sectorId >= allocationTable.length ||
      visited.has(sectorId) ||
      sectors.length > allocationTable.length
    ) {
      throw createUploadError("Struktur file Office lama tidak valid.");
    }
    visited.add(sectorId);

    const sector = readCfbSector(buffer, sectorSize, sectorId);
    sectors.push(sector);
    totalBytes += sector.length;
    if (totalBytes > maxBytes) {
      throw createUploadError("Struktur file Office lama melebihi batas keamanan.");
    }

    const nextSector = allocationTable[sectorId];
    if (
      nextSector === undefined ||
      nextSector === CFB_FREE_SECTOR ||
      nextSector === CFB_FAT_SECTOR ||
      nextSector === CFB_DIFAT_SECTOR
    ) {
      throw createUploadError("Rantai data file Office lama tidak valid.");
    }
    sectorId = nextSector;
  }

  return Buffer.concat(sectors);
}

function inspectLegacyOffice(buffer, format) {
  if (buffer.length < 512 || !buffer.subarray(0, 8).equals(CFB_SIGNATURE)) {
    throw createUploadError("Isi file tidak cocok dengan format Office lama.");
  }

  const majorVersion = buffer.readUInt16LE(26);
  const sectorShift = buffer.readUInt16LE(30);
  if (
    buffer.readUInt16LE(28) !== 0xfffe ||
    !((majorVersion === 3 && sectorShift === 9) || (majorVersion === 4 && sectorShift === 12))
  ) {
    throw createUploadError("Header file Office lama tidak valid.");
  }

  const sectorSize = 2 ** sectorShift;
  const sectorCount = Math.floor(buffer.length / sectorSize) - 1;
  const fatSectorCount = buffer.readUInt32LE(44);
  const firstDirectorySector = buffer.readUInt32LE(48);
  const firstDifatSector = buffer.readUInt32LE(68);
  const difatSectorCount = buffer.readUInt32LE(72);
  if (
    sectorCount < 1 ||
    fatSectorCount < 1 ||
    fatSectorCount > sectorCount ||
    difatSectorCount > sectorCount
  ) {
    throw createUploadError("Tabel alokasi file Office lama tidak valid.");
  }

  const fatSectorIds = [];
  for (let index = 0; index < 109; index += 1) {
    const sectorId = readUInt32(buffer, 76 + index * 4);
    if (sectorId !== CFB_FREE_SECTOR) fatSectorIds.push(sectorId);
  }

  let difatSectorId = firstDifatSector;
  const seenDifat = new Set();
  for (let index = 0; index < difatSectorCount; index += 1) {
    if (
      difatSectorId === CFB_END_OF_CHAIN ||
      difatSectorId >= sectorCount ||
      seenDifat.has(difatSectorId)
    ) {
      throw createUploadError("Tabel DIFAT file Office lama tidak valid.");
    }
    seenDifat.add(difatSectorId);
    const difatSector = readCfbSector(buffer, sectorSize, difatSectorId);
    for (let offset = 0; offset < sectorSize - 4; offset += 4) {
      const sectorId = difatSector.readUInt32LE(offset);
      if (sectorId !== CFB_FREE_SECTOR) fatSectorIds.push(sectorId);
    }
    difatSectorId = difatSector.readUInt32LE(sectorSize - 4);
  }

  if (fatSectorIds.length !== fatSectorCount || fatSectorIds.some((id) => id >= sectorCount)) {
    throw createUploadError("Tabel FAT file Office lama tidak valid.");
  }

  const fatEntriesPerSector = sectorSize / 4;
  const fat = new Uint32Array(fatSectorCount * fatEntriesPerSector);
  fatSectorIds.forEach((sectorId, fatIndex) => {
    const fatSector = readCfbSector(buffer, sectorSize, sectorId);
    for (let entry = 0; entry < fatEntriesPerSector; entry += 1) {
      fat[fatIndex * fatEntriesPerSector + entry] = fatSector.readUInt32LE(entry * 4);
    }
  });

  const directoryBytes = readCfbChain(buffer, sectorSize, fat, firstDirectorySector, buffer.length);
  const entries = [];
  for (let offset = 0; offset + 128 <= directoryBytes.length; offset += 128) {
    const nameLength = directoryBytes.readUInt16LE(offset + 64);
    const objectType = directoryBytes[offset + 66];
    if (objectType === 0 || nameLength < 2 || nameLength > 64 || nameLength % 2 !== 0) continue;
    const name = directoryBytes.subarray(offset, offset + nameLength - 2).toString("utf16le");
    const streamSize = Number(directoryBytes.readBigUInt64LE(offset + 120));
    entries.push({
      name,
      objectType,
      streamSize,
      firstSector: directoryBytes.readUInt32LE(offset + 116),
    });
  }

  const normalizedNames = new Set(entries.map((entry) => entry.name.toLowerCase()));
  const hasWordStream = normalizedNames.has("worddocument");
  const hasExcelStream = normalizedNames.has("workbook") || normalizedNames.has("book");
  const hasMacros = entries.some((entry) => LEGACY_OFFICE_MACRO_PATTERN.test(entry.name));
  if (hasMacros) {
    throw createUploadError("File Office bermakro tidak diizinkan.");
  }

  const isCorrectFormat = format === "doc"
    ? hasWordStream && (normalizedNames.has("0table") || normalizedNames.has("1table"))
    : hasExcelStream;
  if (!isCorrectFormat) {
    throw createUploadError(`Isi file tidak cocok dengan ekstensi .${format}.`);
  }

  const targetEntry = entries.find((entry) =>
    format === "doc"
      ? entry.name.toLowerCase() === "worddocument"
      : ["workbook", "book"].includes(entry.name.toLowerCase())
  );
  if (!targetEntry || targetEntry.objectType !== 2 || targetEntry.streamSize < 32) {
    throw createUploadError(`Struktur file .${format} tidak lengkap.`);
  }
  if (format === "doc") {
    const tableEntry = entries.find((entry) =>
      ["0table", "1table"].includes(entry.name.toLowerCase())
    );
    if (!tableEntry || tableEntry.objectType !== 2 || tableEntry.streamSize === 0) {
      throw createUploadError("Struktur file .doc tidak lengkap.");
    }
  }

  const miniSectorSize = 2 ** buffer.readUInt16LE(32);
  const miniStreamCutoff = readUInt32(buffer, 56);
  let streamData;
  if (targetEntry.streamSize >= miniStreamCutoff) {
    streamData = readCfbChain(
      buffer,
      sectorSize,
      fat,
      targetEntry.firstSector,
      buffer.length
    ).subarray(0, targetEntry.streamSize);
  } else {
    const rootEntry = entries.find((entry) => entry.objectType === 5);
    const miniFatSectorCount = readUInt32(buffer, 64);
    const firstMiniFatSector = readUInt32(buffer, 60);
    if (!rootEntry || miniSectorSize < 8 || miniFatSectorCount < 1) {
      throw createUploadError(`Struktur file .${format} tidak lengkap.`);
    }

    const miniFatBytes = readCfbChain(
      buffer,
      sectorSize,
      fat,
      firstMiniFatSector,
      buffer.length
    ).subarray(0, miniFatSectorCount * sectorSize);
    const miniFat = new Uint32Array(Math.floor(miniFatBytes.length / 4));
    for (let index = 0; index < miniFat.length; index += 1) {
      miniFat[index] = miniFatBytes.readUInt32LE(index * 4);
    }

    const miniStream = readCfbChain(
      buffer,
      sectorSize,
      fat,
      rootEntry.firstSector,
      buffer.length
    ).subarray(0, rootEntry.streamSize);
    const miniSectors = [];
    const seenMiniSectors = new Set();
    let miniSectorId = targetEntry.firstSector;
    let miniBytes = 0;
    while (miniSectorId !== CFB_END_OF_CHAIN) {
      const miniOffset = miniSectorId * miniSectorSize;
      if (
        miniSectorId >= miniFat.length ||
        seenMiniSectors.has(miniSectorId) ||
        miniOffset + miniSectorSize > miniStream.length
      ) {
        throw createUploadError(`Rantai data file .${format} tidak valid.`);
      }
      seenMiniSectors.add(miniSectorId);
      miniSectors.push(miniStream.subarray(miniOffset, miniOffset + miniSectorSize));
      miniBytes += miniSectorSize;
      if (miniBytes > buffer.length) {
        throw createUploadError(`Struktur file .${format} melebihi batas keamanan.`);
      }
      const nextMiniSector = miniFat[miniSectorId];
      if (nextMiniSector === undefined || nextMiniSector === CFB_FREE_SECTOR) {
        throw createUploadError(`Rantai data file .${format} tidak valid.`);
      }
      miniSectorId = nextMiniSector;
    }
    streamData = Buffer.concat(miniSectors).subarray(0, targetEntry.streamSize);
  }

  if (streamData.length < targetEntry.streamSize) {
    throw createUploadError(`Isi file .${format} terpotong.`);
  }
  if (format === "doc") {
    if (streamData.readUInt16LE(0) !== 0xa5ec) {
      throw createUploadError("Isi file tidak cocok dengan dokumen Word .doc.");
    }
  } else {
    const recordType = streamData.readUInt16LE(0);
    const recordLength = streamData.readUInt16LE(2);
    const supportedBofRecords = new Set([0x0809, 0x0409, 0x0209, 0x0009]);
    if (!supportedBofRecords.has(recordType) || recordLength > streamData.length - 4) {
      throw createUploadError("Isi file tidak cocok dengan workbook Excel .xls.");
    }
  }
}

function decodeXmlBuffer(buffer) {
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return buffer.subarray(2).toString("utf16le");
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    const littleEndianBytes = Buffer.from(buffer.subarray(2));
    for (let index = 0; index + 1 < littleEndianBytes.length; index += 2) {
      const byte = littleEndianBytes[index];
      littleEndianBytes[index] = littleEndianBytes[index + 1];
      littleEndianBytes[index + 1] = byte;
    }
    return littleEndianBytes.toString("utf16le");
  }
  return buffer.toString("utf8").replace(/^\uFEFF/, "");
}

function isSpreadsheetMlWorkbook(buffer) {
  const xml = decodeXmlBuffer(buffer);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return false;

  let xmlWithoutProlog = xml.trimStart();
  while (xmlWithoutProlog.startsWith("<?") || xmlWithoutProlog.startsWith("<!--")) {
    const isComment = xmlWithoutProlog.startsWith("<!--");
    const terminator = isComment ? "-->" : "?>";
    const end = xmlWithoutProlog.indexOf(terminator);
    if (end === -1) return false;
    xmlWithoutProlog = xmlWithoutProlog.slice(end + terminator.length).trimStart();
  }
  const rootMatch = xmlWithoutProlog.match(/^<((?:[A-Za-z_][\w.-]*:)?)Workbook\b([^>]*)>/i);
  if (!rootMatch) return false;

  const prefix = rootMatch[1].slice(0, -1);
  const namespaceAttribute = prefix ? `xmlns:${prefix}` : "xmlns";
  const namespacePattern = new RegExp(
    `(?:^|\\s)${namespaceAttribute}\\s*=\\s*(["'])urn:schemas-microsoft-com:office:spreadsheet\\1`,
    "i"
  );
  if (!namespacePattern.test(rootMatch[2])) return false;

  const qualifiedName = (name) => prefix ? `${prefix}:${name}` : name;
  const worksheetPattern = new RegExp(`<${qualifiedName("Worksheet")}\\b`, "i");
  const tablePattern = new RegExp(`<${qualifiedName("Table")}\\b`, "i");
  const closingWorkbookPattern = new RegExp(`</${qualifiedName("Workbook")}\\s*>`, "i");
  return worksheetPattern.test(xmlWithoutProlog) &&
    tablePattern.test(xmlWithoutProlog) &&
    closingWorkbookPattern.test(xmlWithoutProlog);
}

function validateLegacyExcel(buffer) {
  if (buffer.subarray(0, 8).equals(CFB_SIGNATURE)) {
    inspectLegacyOffice(buffer, "xls");
    return;
  }
  if (isSpreadsheetMlWorkbook(buffer)) return;
  throw createUploadError("Isi file tidak cocok dengan workbook Excel .xls.");
}

async function validateUploadedFile(file) {
  const fileName = safeOriginalFileName(file.originalname);
  const extension = path.extname(fileName).toLowerCase();
  const expectedType = ALLOWED_TYPES[extension];

  if (!expectedType) {
    throw createUploadError("Format yang diizinkan: PDF, DOC, DOCX, XLS, XLSX, JPG, JPEG, dan PNG.");
  }

  if (expectedType.ext === "docx" || expectedType.ext === "xlsx") {
    const detectedType = await fileTypeFromBuffer(file.buffer);
    if (!detectedType || detectedType.ext !== expectedType.ext) {
      throw createUploadError("Isi file tidak cocok dengan ekstensi yang dipilih.");
    }
    await inspectOpenXml(file.buffer, expectedType.ext);
  } else if (expectedType.ext === "doc" || expectedType.ext === "xls") {
    if (expectedType.ext === "xls") {
      validateLegacyExcel(file.buffer);
    } else {
      inspectLegacyOffice(file.buffer, expectedType.ext);
    }
  } else {
    const detectedType = await fileTypeFromBuffer(file.buffer);
    const detectedExtension = extension === ".jpeg" ? "jpg" : expectedType.ext;
    if (!detectedType || detectedType.ext !== detectedExtension) {
      throw createUploadError("Isi file tidak cocok dengan ekstensi yang dipilih.");
    }
  }

  return {
    fileName,
    extension: extension.slice(1),
    mimeType: expectedType.mime,
    fileSize: file.size,
    buffer: file.buffer,
  };
}

export { validateUploadedFile };

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;
// Signed upload URLs last two hours. Keep a full day after that boundary so
// slow uploads initiated before expiry cannot race the cleanup worker.
const DIRECT_UPLOAD_CLEANUP_GRACE_MS = 26 * 60 * 60 * 1000;

function parseDirectUploadDescriptor(descriptor) {
  const fileName = safeOriginalFileName(descriptor?.fileName);
  const extension = path.extname(fileName).toLowerCase();
  const expectedType = ALLOWED_TYPES[extension];
  const fileSize = Number(descriptor?.fileSize);
  if (!expectedType) {
    throw createUploadError("Format yang diizinkan: PDF, DOC, DOCX, XLS, XLSX, JPG, JPEG, dan PNG.");
  }
  if (!Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > MAX_ATTACHMENT_SIZE_BYTES) {
    throw createUploadError("Ukuran setiap lampiran harus lebih dari 0 dan maksimal 10 MB.");
  }
  return { fileName, extension: extension.slice(1), mimeType: expectedType.mime, fileSize };
}

function verifyDirectUploadTickets(tickets, documentId, userId) {
  if (!Array.isArray(tickets) || tickets.length < 1 || tickets.length > 5) {
    throw createUploadError("Unggah 1 sampai 5 lampiran dalam satu permintaan.");
  }
  const claims = tickets.map((ticket) => verifyAttachmentUploadTicket(ticket));
  const keys = new Set();
  for (const claim of claims) {
    if (
      String(claim.documentId) !== String(documentId) ||
      String(claim.userId) !== String(userId) ||
      typeof claim.storageKey !== "string" ||
      !validateAttachmentStorageKey(claim.storageKey) ||
      !Number.isFinite(claim.cleanupAfter)
    ) {
      throw createUploadError("Token upload tidak cocok dengan dokumen atau akun ini.", 403);
    }
    if (keys.has(claim.storageKey)) throw createUploadError("Token upload duplikat.");
    keys.add(claim.storageKey);
  }
  return claims;
}

export async function createAttachmentUploadIntents(documentId, userId, descriptors) {
  if (!Array.isArray(descriptors) || descriptors.length < 1 || descriptors.length > 5) {
    throw createUploadError("Unggah 1 sampai 5 lampiran dalam satu permintaan.");
  }
  const files = descriptors.map(parseDirectUploadDescriptor);
  const bucket = getAttachmentBucket();
  const storage = getSupabaseStorageClient().storage.from(bucket);
  const supabaseUrl = process.env.SUPABASE_URL;
  const intents = [];

  for (const file of files) {
    const storageKey = `${randomUUID()}.${file.extension}`;
    const { data, error } = await storage.createSignedUploadUrl(storageKey, { upsert: false });
    if (error) throw error;
    if (!data?.token || !data?.signedUrl) throw new Error("Supabase tidak menghasilkan signed upload URL.");

    const cleanupAfter = Date.now() + DIRECT_UPLOAD_CLEANUP_GRACE_MS;
    const ticket = createAttachmentUploadTicket({
      documentId: String(documentId),
      userId: String(userId),
      fileName: file.fileName,
      storageKey,
      mimeType: file.mimeType,
      fileSize: file.fileSize,
      cleanupAfter,
    });
    intents.push({
      ticket,
      uploadUrl: new URL(data.signedUrl, supabaseUrl).toString(),
      fileName: file.fileName,
      mimeType: file.mimeType,
    });
  }
  return intents;
}

async function scheduleDirectUploadCleanup(claims, error, correlationId) {
  if (!claims.length) return;
  const bucket = getAttachmentBucket();
  let existing = [];
  try {
    existing = await attachmentKeyLookup(claims.map(({ storageKey }) => storageKey));
  } catch (lookupError) {
    console.error("Direct upload cleanup could not verify attachment metadata:", {
      correlationId, bucket, storageKeys: claims.map(({ storageKey }) => storageKey),
      error: lookupError?.message || String(lookupError),
      originalError: error?.message || String(error),
      cleanupScheduled: false,
    });
    return;
  }
  const attached = new Set(existing.map(({ storage_key: key }) => key));
  const unreferenced = claims.filter(({ storageKey }) => !attached.has(storageKey));
  if (!unreferenced.length) return;

  try {
    const result = await cleanupJobEnqueuer(unreferenced.map((claim) => ({
      bucket,
      storageKey: claim.storageKey,
      source: "UPLOAD_COMPENSATION",
      documentId: Number(claim.documentId),
      availableAt: new Date(claim.cleanupAfter),
    })));
    console.error("Direct upload cleanup scheduled after signed URL expiry:", {
      correlationId,
      bucket,
      storageKeys: unreferenced.map(({ storageKey }) => storageKey),
      cleanupJobsCreated: result.created.length,
      cleanupJobsReactivated: result.reactivated.length,
      cleanupJobsAlreadyAvailable: result.alreadyAvailable.length,
      cleanupScheduled: true,
      error: error?.message || String(error),
    });
  } catch (enqueueError) {
    console.error("Direct upload cleanup enqueue failed:", {
      correlationId,
      bucket,
      storageKeys: unreferenced.map(({ storageKey }) => storageKey),
      cleanupScheduled: false,
      error: enqueueError?.message || String(enqueueError),
      originalError: error?.message || String(error),
    });
  }
}

export async function finalizeAttachmentUploads(documentId, userId, tickets) {
  const claims = verifyDirectUploadTickets(tickets, documentId, userId);
  const storage = getSupabaseStorageClient().storage.from(getAttachmentBucket());
  const correlationId = randomUUID();
  const pendingRecords = [];

  try {
    const existing = await attachmentKeyLookup(claims.map(({ storageKey }) => storageKey));
    if (existing.length === claims.length) {
      if (existing.some((row) => String(row.document_id) !== String(documentId))) {
        throw createUploadError("Lampiran sudah terhubung ke dokumen lain.", 409);
      }
      return existing;
    }
    if (existing.length) throw createUploadError("Sebagian lampiran dari upload ini sudah tersimpan.", 409);

    for (const claim of claims) {
      const { data: info, error: infoError } = await storage.info(claim.storageKey);
      if (infoError) throw infoError;
      if (!info) throw createUploadError("File belum ditemukan di Storage. Ulangi upload.", 409);
      const actualSize = Number(info.size);
      if (actualSize !== claim.fileSize || actualSize > MAX_ATTACHMENT_SIZE_BYTES) {
        throw createUploadError("Ukuran file aktual tidak sesuai atau melebihi batas 10 MB.");
      }

      const { data, error } = await storage.download(claim.storageKey);
      if (error) throw error;
      if (!data) throw createUploadError("File belum ditemukan di Storage. Ulangi upload.", 409);
      const buffer = Buffer.from(await data.arrayBuffer());
      if (buffer.length !== actualSize) throw createUploadError("Ukuran file Storage tidak cocok dengan metadata.");
      const valid = await validateUploadedFile({
        originalname: claim.fileName,
        mimetype: claim.mimeType,
        size: buffer.length,
        buffer,
      });
      pendingRecords.push({
        documentId: Number(documentId),
        fileName: valid.fileName,
        storageKey: claim.storageKey,
        mimeType: valid.mimeType,
        fileSize: valid.fileSize,
      });
    }

    return await attachmentRecordWriter(pendingRecords);
  } catch (error) {
    const attached = await attachmentKeyLookup(claims.map(({ storageKey }) => storageKey)).catch(() => null);
    if (attached?.length === claims.length && attached.every((row) => String(row.document_id) === String(documentId))) {
      return attached;
    }
    if (attached) await scheduleDirectUploadCleanup(claims, error, correlationId);
    else {
      console.error("Direct upload failed and PostgreSQL metadata status could not be verified:", {
        correlationId,
        bucket: getAttachmentBucket(),
        storageKeys: claims.map(({ storageKey }) => storageKey),
        cleanupScheduled: false,
        error: error?.message || String(error),
      });
    }
    throw error;
  }
}

export async function storeAttachments(documentId, files) {
  if (!Array.isArray(files) || files.length === 0) {
    throw createUploadError("Pilih setidaknya satu lampiran untuk diunggah.");
  }

  const validFiles = await Promise.all(files.map(validateUploadedFile));
  const pendingRecords = [];
  const attemptedKeys = [];
  const correlationId = randomUUID();
  const bucket = getAttachmentBucket();
  const storage = getSupabaseStorageClient().storage.from(bucket);

  try {
    for (const file of validFiles) {
      const storageKey = `${randomUUID()}.${file.extension}`;
      // Track before upload: on a network timeout the object may have reached Storage
      // even though the client did not receive a successful response.
      attemptedKeys.push(storageKey);
      const { error } = await storage.upload(storageKey, file.buffer, {
        contentType: file.mimeType,
        upsert: false,
      });
      if (error) throw error;
      pendingRecords.push({
        documentId,
        fileName: file.fileName,
        storageKey,
        mimeType: file.mimeType,
        fileSize: file.fileSize,
      });
    }

    const records = await attachmentRecordWriter(pendingRecords);
    return records;
  } catch (error) {
    if (attemptedKeys.length > 0) {
      let cleanupError;
      try {
        ({ error: cleanupError } = await storage.remove(attemptedKeys));
      } catch (removeException) {
        cleanupError = removeException;
      }
      if (cleanupError) {
        let cleanupJobCount = 0;
        let cleanupJobsAlreadyAvailable = 0;
        let cleanupJobsReactivated = 0;
        let enqueueError;
        try {
          const enqueueResult = await cleanupJobEnqueuer(attemptedKeys.map((storageKey) => ({
            bucket,
            storageKey,
            source: "UPLOAD_COMPENSATION",
            documentId,
          })));
          cleanupJobCount = enqueueResult.created.length + enqueueResult.reactivated.length;
          cleanupJobsReactivated = enqueueResult.reactivated.length;
          cleanupJobsAlreadyAvailable = enqueueResult.alreadyAvailable.length;
        } catch (error) {
          enqueueError = error;
        }
        console.error("Supabase Storage upload compensation failed:", {
          correlationId,
          bucket,
          storageKeys: attemptedKeys,
          cleanupJobsQueued: cleanupJobCount,
          cleanupJobsCreated: cleanupJobCount - cleanupJobsReactivated,
          cleanupJobsReactivated,
          cleanupJobsAlreadyAvailable,
          enqueueFailed: Boolean(enqueueError),
          error: cleanupError.message || String(cleanupError),
          originalError: error?.message || String(error),
          enqueueError: enqueueError?.message,
        });
        if (error instanceof Error) {
          error.storageReconciliation = {
            correlationId,
            bucket,
            storageKeys: attemptedKeys,
            cleanupJobsQueued: cleanupJobCount,
          };
        }
      }
    }
    throw error;
  }
}

export function validateAttachmentStorageKey(storageKey) {
  if (
    typeof storageKey !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|doc|docx|xls|xlsx|jpg|jpeg|png)$/i.test(storageKey)
  ) {
    throw new Error("Storage key lampiran tidak valid.");
  }
  return storageKey;
}

export async function deleteStoredAttachments(storageKeys) {
  const bucket = getAttachmentBucket();
  let keys;
  try {
    keys = storageKeys.map(validateAttachmentStorageKey);
  } catch (error) {
    return [{ error, bucket, keys: storageKeys }];
  }
  if (!keys.length) return [];
  try {
    const { error } = await getSupabaseStorageClient().storage
      .from(bucket)
      .remove(keys);
    return error ? [{ error, bucket, keys }] : [];
  } catch (error) {
    return [{ error, bucket, keys }];
  }
}

export async function getStoredAttachmentForDownload(documentId, attachmentId) {
  const attachment = await attachmentLookup(documentId, attachmentId);
  if (!attachment) return null;

  const storageKey = validateAttachmentStorageKey(attachment.storage_key);
  const { data, error } = await getSupabaseStorageClient().storage
    .from(getAttachmentBucket())
    .download(storageKey);
  if (error) throw error;
  if (!data) throw new Error("Objek lampiran tidak ditemukan di Supabase Storage.");

  return {
    attachment,
    file: data,
  };
}

export async function createStoredAttachmentDownloadUrl(documentId, attachmentId) {
  const attachment = await attachmentLookup(documentId, attachmentId);
  if (!attachment) return null;
  const storageKey = validateAttachmentStorageKey(attachment.storage_key);
  const { data, error } = await getSupabaseStorageClient().storage
    .from(getAttachmentBucket())
    .createSignedUrl(storageKey, 60, { download: attachment.file_name });
  if (error) throw error;
  if (!data?.signedUrl) throw new Error("Supabase tidak menghasilkan signed download URL.");
  return { attachment, signedUrl: data.signedUrl };
}
