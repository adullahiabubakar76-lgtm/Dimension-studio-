import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const DEFAULT_BUCKET = "dimension-studio-assets";
const SAFE_BUCKET_PATTERN = /^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$/;
const SAFE_ID_PATTERN = /^[a-f0-9]{12}$/;

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = "";

function parseValidHttpUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getSupabaseBucket(): string {
  const raw = process.env.SUPABASE_STORAGE_BUCKET?.trim() || DEFAULT_BUCKET;
  return SAFE_BUCKET_PATTERN.test(raw) ? raw : DEFAULT_BUCKET;
}

export function getSupabaseServerClient(): SupabaseClient | null {
  const rawUrl = process.env.SUPABASE_URL?.trim() || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!rawUrl || !serviceKey) {
    return null;
  }

  const validOrigin = parseValidHttpUrl(rawUrl);
  if (!validOrigin) {
    return null;
  }

  const keySignature = `${validOrigin}:${serviceKey.length}`;
  if (cachedClient && cachedConfigKey === keySignature) {
    return cachedClient;
  }

  cachedClient = createClient(validOrigin, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  cachedConfigKey = keySignature;
  return cachedClient;
}

export interface UploadSharedAssetInput {
  id: string;
  ext: string;
  mimeType: string;
  filename: string;
  buffer: Buffer;
}

export interface StoredSharedAsset {
  id: string;
  ext: string;
  mimeType: string;
  filename: string;
  publicUrl: string;
  storagePath: string;
}

const ALLOWED_EXTS = new Set(["webp", "jpg", "png"]);

export async function uploadSharedAssetToSupabase(
  input: UploadSharedAssetInput
): Promise<StoredSharedAsset | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase || !SAFE_ID_PATTERN.test(input.id) || !ALLOWED_EXTS.has(input.ext)) {
    return null;
  }

  const bucket = getSupabaseBucket();
  const storagePath = `shared/${input.id}.${input.ext}`;

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(storagePath, input.buffer, {
      contentType: input.mimeType,
      upsert: false,
      cacheControl: "86400",
    });

  if (uploadError) {
    throw new Error(`Supabase storage upload failed: ${uploadError.message}`);
  }

  const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(storagePath);
  const publicUrl = urlData.publicUrl;

  const { error: insertError } = await supabase.from("shared_assets").insert({
    id: input.id,
    ext: input.ext,
    mime_type: input.mimeType,
    filename: input.filename,
    storage_path: storagePath,
    public_url: publicUrl,
  });

  if (insertError) {
    console.error("Supabase shared_assets metadata insert error:", insertError.message);
  }

  return {
    id: input.id,
    ext: input.ext,
    mimeType: input.mimeType,
    filename: input.filename,
    publicUrl,
    storagePath,
  };
}

const EXT_TO_MIME: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  png: "image/png",
};

export async function fetchSharedAssetFromSupabase(
  id: string,
  extHint?: string
): Promise<{
  mimeType: string;
  filename: string;
  buffer: Buffer;
} | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase || !SAFE_ID_PATTERN.test(id)) {
    return null;
  }

  const bucket = getSupabaseBucket();
  const { data: meta } = await supabase
    .from("shared_assets")
    .select("mime_type, filename, storage_path")
    .eq("id", id)
    .maybeSingle();

  if (meta?.storage_path) {
    const { data: blob, error: downloadError } = await supabase.storage
      .from(bucket)
      .download(meta.storage_path);

    if (!downloadError && blob) {
      const arrayBuffer = await blob.arrayBuffer();
      return {
        mimeType: meta.mime_type,
        filename: meta.filename,
        buffer: Buffer.from(arrayBuffer),
      };
    }
  }

  const candidates =
    extHint && ALLOWED_EXTS.has(extHint) ? [extHint] : ["webp", "png", "jpg"];

  for (const ext of candidates) {
    const storagePath = `shared/${id}.${ext}`;
    const { data: blob, error: downloadError } = await supabase.storage
      .from(bucket)
      .download(storagePath);
    if (!downloadError && blob) {
      const arrayBuffer = await blob.arrayBuffer();
      return {
        mimeType: EXT_TO_MIME[ext] || "application/octet-stream",
        filename: `dimension-studio-${id}.${ext}`,
        buffer: Buffer.from(arrayBuffer),
      };
    }
  }

  return null;
}
