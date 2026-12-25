import { NextResponse } from "next/server";
import { requireWorkshopAuth, internalErrorResponse } from "@/lib/auth/api-auth";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> }
) {
  const auth = await requireWorkshopAuth(false);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;
  const { id, fileId } = await params;

  try {
    // 2. Fetch the design file record to verify it belongs to the order and get the storage path
    const { data: file, error: fetchError } = await supabase
      .from("design_files")
      .select("*")
      .eq("id", fileId)
      .eq("order_id", id)
      .single();

    if (fetchError || !file) {
      return NextResponse.json({ error: "Design file not found or unauthorized" }, { status: 404 });
    }

    // 3. Extract storage path from file_url
    // Expected format: .../storage/v1/object/public/design-files/PATH_WE_NEED
    let storagePath = "";
    try {
      const url = new URL(file.file_url);
      const pathSegments = url.pathname.split("/design-files/");
      if (pathSegments.length > 1) {
        storagePath = decodeURIComponent(pathSegments[1]);
      } else {
        throw new Error("Could not parse storage path from URL");
      }
    } catch (err) {
      console.error("Path extraction failed:", err);
      // Fallback: if we can't delete from storage, we might still want to delete from DB
      // but let's be safe and fail here if we can't find the path.
      return NextResponse.json({ error: "Failed to parse file storage path" }, { status: 500 });
    }

    // 4. Delete from Supabase Storage
    const { error: storageError } = await supabase.storage
      .from("design-files")
      .remove([storagePath]);

    if (storageError) {
      const msg = storageError.message || "Storage deletion failed";
      if (!/not found/i.test(msg)) {
        return NextResponse.json(
          { error: `Failed to remove file from storage: ${msg}` },
          { status: 500 }
        );
      }
    }

    // 5. Delete from DB
    const { error: dbError } = await supabase
      .from("design_files")
      .delete()
      .eq("id", fileId);

    if (dbError) {
      return internalErrorResponse("Design File DELETE", dbError);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return internalErrorResponse("Design File DELETE", err);
  }
}
