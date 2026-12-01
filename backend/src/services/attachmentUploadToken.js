import { createHmac, timingSafeEqual } from "node:crypto";

const TOKEN_TTL_MS = 2 * 60 * 60 * 1000 + 5 * 60 * 1000;

function getSecret() {
  const secret = process.env.ATTACHMENT_UPLOAD_TOKEN_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("ATTACHMENT_UPLOAD_TOKEN_SECRET wajib disetel dengan minimal 32 karakter.");
  }
  return secret;
}

function sign(encodedPayload, secret) {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

export function createAttachmentUploadTicket(claims, secret = getSecret(), now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({
    ...claims,
    issuedAt: now,
    expiresAt: now + TOKEN_TTL_MS,
  })).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyAttachmentUploadTicket(ticket, secret = getSecret(), now = Date.now()) {
  if (typeof ticket !== "string") throw new Error("Token upload lampiran tidak valid.");
  const [encodedPayload, suppliedSignature, ...extra] = ticket.split(".");
  if (!encodedPayload || !suppliedSignature || extra.length) {
    throw new Error("Token upload lampiran tidak valid.");
  }

  const expectedSignature = sign(encodedPayload, secret);
  const supplied = Buffer.from(suppliedSignature);
  const expected = Buffer.from(expectedSignature);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw new Error("Token upload lampiran tidak valid.");
  }

  let claims;
  try {
    claims = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
  } catch {
    throw new Error("Token upload lampiran tidak valid.");
  }
  if (!claims || !Number.isFinite(claims.expiresAt) || claims.expiresAt <= now) {
    throw new Error("Token upload lampiran sudah kedaluwarsa.");
  }
  return claims;
}

export const ATTACHMENT_UPLOAD_TICKET_TTL_MS = TOKEN_TTL_MS;
