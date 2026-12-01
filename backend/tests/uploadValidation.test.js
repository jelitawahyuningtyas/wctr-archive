import assert from "node:assert/strict";
import test from "node:test";
import { validateUploadedFile } from "../src/services/fileService.js";

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(entries) {
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;

  for (const [name, contentText] of entries) {
    const nameBytes = Buffer.from(name);
    const content = Buffer.from(contentText);
    const checksum = crc32(content);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(content.length, 18);
    localHeader.writeUInt32LE(content.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localParts.push(localHeader, nameBytes, content);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(content.length, 20);
    centralHeader.writeUInt32LE(content.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt32LE(localOffset, 42);
    centralParts.push(centralHeader, nameBytes);
    localOffset += localHeader.length + nameBytes.length + content.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralDirectory.length, 12);
  endRecord.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localParts, centralDirectory, endRecord]);
}

export function makeOpenXmlFile(format) {
  const contentType = format === "docx"
    ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml";
  const partName = format === "docx" ? "/word/document.xml" : "/xl/workbook.xml";
  const mainPath = format === "docx" ? "word/document.xml" : "xl/workbook.xml";
  return makeZip([
    ["[Content_Types].xml", `<Types><Override PartName="${partName}" ContentType="${contentType}"/></Types>`],
    [mainPath, "<document/>"],
  ]);
}

function makeDirectoryEntry(name, objectType, startSector, streamSize) {
  const entry = Buffer.alloc(128);
  const nameBytes = Buffer.from(`${name}\0`, "utf16le");
  nameBytes.copy(entry, 0);
  entry.writeUInt16LE(nameBytes.length, 64);
  entry[66] = objectType;
  entry.writeUInt32LE(0xffffffff, 68);
  entry.writeUInt32LE(0xffffffff, 72);
  entry.writeUInt32LE(0xffffffff, 76);
  entry.writeUInt32LE(startSector, 116);
  entry.writeBigUInt64LE(BigInt(streamSize), 120);
  return entry;
}

export function makeLegacyOfficeFile(format) {
  const streamSize = 4096;
  const sectorsPerStream = streamSize / 512;
  const streamNames = format === "doc"
    ? ["WordDocument", "0Table"]
    : ["Workbook"];
  const directoryEntries = [makeDirectoryEntry("Root Entry", 5, 0xfffffffe, 0)];
  let nextDataSector = 2;
  const dataSectors = [];
  const fatValues = new Array(128).fill(0xffffffff);
  fatValues[0] = 0xfffffffd;
  fatValues[1] = 0xfffffffe;

  for (const streamName of streamNames) {
    const stream = Buffer.alloc(streamSize);
    if (streamName === "WordDocument") stream.writeUInt16LE(0xa5ec, 0);
    if (streamName === "Workbook") {
      stream.writeUInt16LE(0x0809, 0);
      stream.writeUInt16LE(16, 2);
    }
    const firstSector = nextDataSector;
    for (let index = 0; index < sectorsPerStream; index += 1) {
      const sectorId = nextDataSector + index;
      fatValues[sectorId] = index === sectorsPerStream - 1 ? 0xfffffffe : sectorId + 1;
      dataSectors.push(stream.subarray(index * 512, (index + 1) * 512));
    }
    directoryEntries.push(makeDirectoryEntry(streamName, 2, firstSector, streamSize));
    nextDataSector += sectorsPerStream;
  }

  const header = Buffer.alloc(512);
  Buffer.from("D0CF11E0A1B11AE1", "hex").copy(header, 0);
  header.writeUInt16LE(0x003e, 24);
  header.writeUInt16LE(3, 26);
  header.writeUInt16LE(0xfffe, 28);
  header.writeUInt16LE(9, 30);
  header.writeUInt16LE(6, 32);
  header.writeUInt32LE(1, 44);
  header.writeUInt32LE(1, 48);
  header.writeUInt32LE(4096, 56);
  header.writeUInt32LE(0xfffffffe, 60);
  header.writeUInt32LE(0, 64);
  header.writeUInt32LE(0xfffffffe, 68);
  header.writeUInt32LE(0, 72);
  for (let index = 0; index < 109; index += 1) {
    header.writeUInt32LE(index === 0 ? 0 : 0xffffffff, 76 + index * 4);
  }

  const fatSector = Buffer.alloc(512);
  fatValues.forEach((value, index) => fatSector.writeUInt32LE(value >>> 0, index * 4));
  const directorySector = Buffer.alloc(512);
  Buffer.concat(directoryEntries).copy(directorySector);
  return Buffer.concat([header, fatSector, directorySector, ...dataSectors]);
}

function fakeUpload(originalname, buffer) {
  return { originalname, buffer, size: buffer.length };
}

export const uploadFixtures = {
  pdf: Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF", "ascii"),
  jpeg: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
  png: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB", "base64"),
};

const spreadsheetMlXls = Buffer.from(
  '<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet><Table/></Worksheet></Workbook>',
  "utf8"
);

test("accepts every supported extension and assigns matching MIME/storage extension", async () => {
  const supported = [
    ["sample.pdf", uploadFixtures.pdf, "pdf", "application/pdf"],
    ["sample.doc", makeLegacyOfficeFile("doc"), "doc", "application/msword"],
    ["sample.docx", makeOpenXmlFile("docx"), "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ["sample.xls", makeLegacyOfficeFile("xls"), "xls", "application/vnd.ms-excel"],
    ["sample-spreadsheetml.xls", spreadsheetMlXls, "xls", "application/vnd.ms-excel"],
    ["sample.xlsx", makeOpenXmlFile("xlsx"), "xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    ["sample.jpg", uploadFixtures.jpeg, "jpg", "image/jpeg"],
    ["sample.jpeg", uploadFixtures.jpeg, "jpeg", "image/jpeg"],
    ["sample.png", uploadFixtures.png, "png", "image/png"],
  ];

  for (const [name, buffer, extension, mimeType] of supported) {
    const result = await validateUploadedFile(fakeUpload(name, buffer));
    assert.equal(result.extension, extension, name);
    assert.equal(result.mimeType, mimeType, name);
  }
});

test("rejects unsupported extensions and content that does not match its extension", async () => {
  await assert.rejects(
    validateUploadedFile(fakeUpload("malware.exe", Buffer.from("MZ executable"))),
    { statusCode: 400 }
  );
  await assert.rejects(
    validateUploadedFile(fakeUpload("fake.docx", Buffer.from("not a zip"))),
    { statusCode: 400 }
  );
  await assert.rejects(
    validateUploadedFile(fakeUpload("fake.xls", makeLegacyOfficeFile("doc"))),
    { statusCode: 400 }
  );
  await assert.rejects(
    validateUploadedFile(fakeUpload("fake-xml.xls", Buffer.from("<Workbook><Worksheet><Table/></Worksheet></Workbook>"))),
    { statusCode: 400 }
  );
  await assert.rejects(
    validateUploadedFile(fakeUpload("fake.pdf", makeOpenXmlFile("docx"))),
    { statusCode: 400 }
  );
});
