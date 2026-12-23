import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

let cachedProjectId: string | null = null;
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

function getFirebaseProjectId(): string | null {
  if (cachedProjectId) return cachedProjectId;
  const envId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (envId) {
    cachedProjectId = envId;
    return cachedProjectId;
  }
  try {
    const configPath = path.resolve(__dirname, "../../firebase-applet-config.json");
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, "utf8")) as {
        projectId?: string;
      };
      if (parsed.projectId && /^[a-z0-9-]+$/.test(parsed.projectId)) {
        cachedProjectId = parsed.projectId;
        return cachedProjectId;
      }
    }
  } catch {
    // Missing or unreadable config
  }
  return null;
}

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (Object.keys(cachedCerts).length > 0 && now < certsExpiresAt) {
    return cachedCerts;
  }

  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error("Unable to fetch Firebase verification certificates.");
  }
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;

  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpiresAt = now + ttlSec * 1000;
  return cachedCerts;
}

function base64UrlDecode(segment: string): Buffer {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + "=".repeat(padLen), "base64");
}

export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

export async function verifyFirebaseIdToken(
  authorizationHeader: string | undefined
): Promise<VerifiedFirebaseUser | null> {
  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authorizationHeader.slice(7).trim();
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }

  const projectId = getFirebaseProjectId();
  if (!projectId) {
    return null;
  }

  try {
    const header = JSON.parse(base64UrlDecode(parts[0]).toString("utf8")) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== "RS256" || typeof header.kid !== "string") {
      return null;
    }

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) {
      return null;
    }

    const signedData = `${parts[0]}.${parts[1]}`;
    const signature = base64UrlDecode(parts[2]);
    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(signedData);
    verifier.end();
    if (!verifier.verify(cert, signature)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(parts[1]).toString("utf8")) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      typeof payload.sub !== "string" ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.sub) ||
      typeof payload.exp !== "number" ||
      payload.exp <= nowSec ||
      typeof payload.iat !== "number" ||
      payload.iat > nowSec + 300
    ) {
      return null;
    }

    return {
      uid: payload.sub,
      email: typeof payload.email === "string" ? payload.email : undefined,
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}
