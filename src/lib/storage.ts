import "server-only";
import { sb } from "./supabase/server";

const OK = ["image/jpeg", "image/png", "image/webp"];
export async function uploadImage(bucket: "visitor-photos" | "bills", file: FormDataEntryValue | null): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  if (!OK.includes(file.type)) throw new Error("Please upload a JPG, PNG or WebP photo.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Photo is too large (max 5 MB).");
  const s = await sb();
  const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg"}`;
  const { error } = await s.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return path;
}
/** Short-lived (10 min) signed URL, generated per request under the viewer's own permissions. */
export async function signedUrl(bucket: "visitor-photos" | "bills", path: string | null | undefined) {
  if (!path) return null;
  const s = await sb();
  const { data } = await s.storage.from(bucket).createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}
