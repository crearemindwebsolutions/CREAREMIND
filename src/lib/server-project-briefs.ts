import { createDecipheriv } from "node:crypto";
import encryptedBriefs from "./project-briefs/encrypted-briefs.json";

interface EncryptedBrief {
  projectTitle: string;
  nonce: string;
  encrypted: string;
}
const records: Record<string, EncryptedBrief> = encryptedBriefs;
const normalizeTitle = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

export function matchingProjectBrief(teamId: string, projectTitle: string): EncryptedBrief | undefined {
  if (!/^TEAM-\d{1,12}$/.test(teamId) || !/^CM-PROJ-\d+\s*\|/.test(projectTitle.trim())) return;
  const record = records[teamId];
  return record && normalizeTitle(record.projectTitle) === normalizeTitle(projectTitle) ? record : undefined;
}

/** Source PDFs are encrypted at rest in the public repository. Never expose the key to the client. */
export function decryptProjectBrief(teamId: string, record: EncryptedBrief, keyBase64: string): Buffer {
  const key = Buffer.from(keyBase64, "base64");
  if (key.length !== 32) throw new Error("Project brief key unavailable");
  const encrypted = Buffer.from(record.encrypted, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(record.nonce, "base64"));
  decipher.setAAD(Buffer.from(teamId + "\n" + record.projectTitle));
  decipher.setAuthTag(encrypted.subarray(-16));
  const pdf = Buffer.concat([decipher.update(encrypted.subarray(0, -16)), decipher.final()]);
  if (pdf.subarray(0, 5).toString() !== "%PDF-") throw new Error("Invalid project brief");
  return pdf;
}
