import imageCompression from "browser-image-compression";
import { createClient } from "./supabase/client";
import { validateImageFile } from "./security/uploads";

export async function compressAndUpload(
  file: File,
  path: string,
  bucket: string = "qc-photos"
): Promise<string> {
  const check = validateImageFile(file);
  if (!check.ok) {
    throw new Error(check.error);
  }

  const options = {
    maxSizeMB: 0.5,
    maxWidthOrHeight: 1920,
    useWebWorker: true,
  };

  try {
    const compressedFile = await imageCompression(file, options);
    const supabase = createClient();

    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(path, compressedFile, {
        cacheControl: "3600",
        upsert: false,
      });

    if (error) throw error;

    const { data: publicUrlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(data.path);

    return publicUrlData.publicUrl;
  } catch (error) {
    console.error("Error in compressAndUpload:", error);
    throw error;
  }
}

/**
 * Compresses and uploads a treasury bill photo into the private `treasury-receipts` bucket,
 * returning a `storage://` reference resolved via short-lived signed URLs.
 */
export async function uploadPrivateReceipt(
  file: File,
  path: string
): Promise<string> {
  const check = validateImageFile(file);
  if (!check.ok) {
    throw new Error(check.error);
  }

  const compressedFile = await imageCompression(file, {
    maxSizeMB: 0.6,
    maxWidthOrHeight: 1920,
    useWebWorker: true,
  });

  const supabase = createClient();
  const { data, error } = await supabase.storage
    .from("treasury-receipts")
    .upload(path, compressedFile, {
      cacheControl: "3600",
      upsert: false,
    });

  if (error) throw error;
  return `storage://treasury-receipts/${data.path}`;
}
