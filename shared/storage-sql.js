// SQL helpers for Supabase Storage, shared by the website and the CLI. No dependencies.

export const DEFAULT_BUCKET = Object.freeze({
  bucket: "cutouts",
  /** Public buckets serve files at a plain URL (good for avatars, product photos). Private ones need signed URLs (use this for ID photos). */
  isPublic: true,
  /** The bucket refuses anything bigger. A WebP cutout is usually 50 to 400 KB; a PNG one can be several MB. "" = no limit. */
  maxSize: "2MB",
  /** The bucket refuses other types. "" = any type. */
  mimeTypes: "image/webp, image/png, image/jpeg",
  /** Who may upload: "authenticated" (signed-in users), "own-folder" (signed-in users, only in a folder named after their id) or "anyone" (demos only). */
  who: "authenticated",
})

const BUCKET_RE = /^[a-z0-9][a-z0-9._-]{0,62}$/

export function checkBucketName(name) {
  const n = String(name || "").trim()
  if (!n) return "Give the bucket a name."
  if (!BUCKET_RE.test(n)) return "Use lowercase letters, numbers, dots, dashes or underscores (max 63)."
  return null
}

/** "1MB" / "500 kb" / "1048576" -> bytes, or null for empty. Throws on nonsense. */
export function sizeToBytes(input) {
  const s = String(input ?? "").trim()
  if (!s) return null
  const m = /^([\d.]+)\s*(b|kb|k|mb|m|gb|g)?$/i.exec(s)
  if (!m) throw new Error(`Can't read the size "${s}". Try 500KB or 2MB.`)
  const u = (m[2] || "b").toLowerCase()[0]
  return Math.round(parseFloat(m[1]) * (u === "k" ? 1024 : u === "m" ? 1024 ** 2 : u === "g" ? 1024 ** 3 : 1))
}

const q = (s) => `'${String(s).replace(/'/g, "''")}'`
/** A quoted identifier, for policy names. */
const qi = (s) => `"${String(s).replace(/"/g, '""')}"`

/**
 * SQL that creates (or updates) a bucket with a size limit, allowed types and upload policies.
 * Safe to run more than once.
 */
export function bucketSql(options = {}) {
  const o = { ...DEFAULT_BUCKET, ...options }
  const bad = checkBucketName(o.bucket)
  if (bad) throw new Error(bad)
  const bucket = o.bucket.trim()
  const bytes = sizeToBytes(o.maxSize)
  const types = String(o.mimeTypes || "")
    .split(/[\s,]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
  const role = o.who === "anyone" ? "anon, authenticated" : "authenticated"
  const owner = o.who === "own-folder" ? `\n    and (storage.foldername(name))[1] = (select auth.uid()::text)` : ""
  const p = (action) => qi(`ccd ${bucket}: ${action}`)

  const lines = [
    `-- Cutting Clean Data: storage bucket "${bucket}"`,
    `-- Run in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again after changes.`,
    ``,
    `-- 1. The bucket, with a size cap${bytes ? ` (${o.maxSize.trim()})` : ""} and allowed file types.`,
    `--    Anything too big or of another type is refused, so the bucket only ever holds cutouts.`,
    `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)`,
    `values (${q(bucket)}, ${q(bucket)}, ${o.isPublic ? "true" : "false"}, ${bytes ?? "null"}, ${types.length ? `array[${types.map(q).join(", ")}]` : "null"})`,
    `on conflict (id) do update`,
    `  set public = excluded.public,`,
    `      file_size_limit = excluded.file_size_limit,`,
    `      allowed_mime_types = excluded.allowed_mime_types;`,
    ``,
    `-- 2. Who may upload, replace and delete files (${o.who === "anyone" ? "ANYONE with your public key: use this for demos only" : o.who === "own-folder" ? "signed-in users, only inside a folder named after their user id" : "any signed-in user"}).`,
    `drop policy if exists ${p("upload")} on storage.objects;`,
    `create policy ${p("upload")} on storage.objects`,
    `  for insert to ${role}`,
    `  with check (bucket_id = ${q(bucket)}${owner});`,
    ``,
    `drop policy if exists ${p("replace")} on storage.objects;`,
    `create policy ${p("replace")} on storage.objects`,
    `  for update to ${role}`,
    `  using (bucket_id = ${q(bucket)}${owner});`,
    ``,
    `drop policy if exists ${p("delete")} on storage.objects;`,
    `create policy ${p("delete")} on storage.objects`,
    `  for delete to ${role}`,
    `  using (bucket_id = ${q(bucket)}${owner});`,
    ``,
    `-- 3. Who may list and download through the API${o.isPublic ? " (public URLs work for everyone anyway)" : ""}.`,
    `drop policy if exists ${p("read")} on storage.objects;`,
    `create policy ${p("read")} on storage.objects`,
    `  for select to ${role}`,
    `  using (bucket_id = ${q(bucket)}${owner});`,
    ``,
  ]
  return lines.join("\n")
}
