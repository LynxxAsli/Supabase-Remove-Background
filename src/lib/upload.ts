import { createClient, type SupabaseClient } from "@supabase/supabase-js"

// Uploads go straight from this browser to the person's own Supabase project with supabase-js.
// There is no server of ours in between.

export type KeyCheck = { ok: boolean; message: string }

function decodeBase64Url(s: string) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/")
  return atob(b64 + "===".slice((b64.length + 3) % 4))
}

/** Only public keys belong in a web page. Secret / service_role keys are refused. */
export function inspectKey(key: string): KeyCheck {
  const k = key.trim()
  if (!k) return { ok: false, message: "Paste the project's anon or publishable key." }
  if (k.startsWith("sb_secret_")) return { ok: false, message: "That is a SECRET key. Never paste it into a website. Use the publishable key." }
  if (k.startsWith("sb_publishable_")) return { ok: true, message: "Publishable key: fine to use here." }
  const parts = k.split(".")
  if (parts.length === 3) {
    try {
      const role = JSON.parse(decodeBase64Url(parts[1])).role
      if (role === "service_role") return { ok: false, message: "That is the service_role key. It bypasses all security. Use the anon key." }
      if (role === "anon") return { ok: true, message: "Anon key: fine to use here." }
      return { ok: false, message: `This key has role "${role}". Use the anon key.` }
    } catch {
      /* fall through */
    }
  }
  return { ok: false, message: "That doesn't look like a Supabase key." }
}

/** "abc" / "abc.supabase.co" / "https://abc.supabase.co/" -> "https://abc.supabase.co" */
export function normalizeUrl(input: string): string | null {
  let s = input.trim()
  if (!s) return null
  if (/^[a-z0-9]{20}$/i.test(s)) s = `https://${s}.supabase.co`
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`
  try {
    const u = new URL(s)
    return `${u.protocol}//${u.host}`
  } catch {
    return null
  }
}

const clients = new Map<string, SupabaseClient>()
export function client(url: string, key: string) {
  const id = `${url}|${key}`
  let c = clients.get(id)
  if (!c) {
    c = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
    clients.set(id, c)
  }
  return c
}

/** Turns Storage errors into something a student can act on. */
export function explainUploadError(message: string, bucket: string) {
  const m = message.toLowerCase()
  if (m.includes("bucket not found")) return `There's no bucket called "${bucket}". Create it with the SQL on Set up → Bucket.`
  if (m.includes("row-level security") || m.includes("unauthorized") || m.includes("403"))
    return `The bucket's policies don't let this key upload. On Set up → Bucket choose "Anyone (demo)", or sign users in.`
  if (m.includes("already exists") || m.includes("duplicate")) return "A file with that name is already there. Tick “Replace existing”."
  if (m.includes("mime type") || m.includes("not supported")) return "The bucket doesn't allow this file type. Save as WebP, or add the type on Set up → Bucket."
  if (m.includes("maximum allowed size") || m.includes("too large") || m.includes("payload")) return "Bigger than the bucket's size limit. Save as WebP, pick a smaller frame, or raise the limit on Set up → Bucket."
  if (m.includes("failed to fetch") || m.includes("network")) return "Couldn't reach the project. Is the URL right, and is the project paused?"
  return message
}
