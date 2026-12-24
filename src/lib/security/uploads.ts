export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
] as const;

export type UploadValidationResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Validates uploaded image blobs on size (<= 5 MB) and allowed MIME types before compression/upload.
 */
export function validateImageFile(file: {
  size: number;
  type: string;
  name?: string;
}): UploadValidationResult {
  if (!file || typeof file.size !== "number" || file.size <= 0) {
    return { ok: false, error: "File is empty or unreadable." };
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return { ok: false, error: "Image must be 5 MB or smaller." };
  }
  const normalizedType = (file.type || "").toLowerCase().trim();
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      normalizedType as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
    )
  ) {
    return {
      ok: false,
      error: "Only JPEG, PNG, WEBP, or HEIC/HEIF image files are allowed.",
    };
  }
  return { ok: true };
}

/**
 * Validates photo/receipt references against storage:// URIs, safe object keys, or HTTPS URLs.
 * Rejects javascript:, data:, vbscript:, protocol-relative //, and traversal segments.
 */
export function isSafeStorageOrHttpsUrl(
  rawUrl: string | null | undefined,
  allowHttpLocal = false
): boolean {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || /[\r\n\t\0]/.test(trimmed)) {
    return false;
  }

  if (trimmed.startsWith("//")) return false;

  if (trimmed.startsWith("storage://")) {
    const key = trimmed.slice("storage://".length);
    return /^[a-z0-9_-]+\/[a-zA-Z0-9_.\-/]+$/.test(key) && !key.includes("..");
  }

  // Plain object key inside a known bucket (e.g., "2026/12/receipt.webp")
  if (!trimmed.includes("://") && !trimmed.startsWith("/")) {
    return /^[a-zA-Z0-9_.\-/]+$/.test(trimmed) && !trimmed.includes("..");
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") return true;
    if (
      allowHttpLocal &&
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
