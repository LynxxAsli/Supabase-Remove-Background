#!/usr/bin/env node
// Cutting Clean Data CLI: remove the background of whole folders of photos on your own computer.
// Run `node scripts/cutout.mjs --help` for everything it can do.
//
// Needs `sharp` and `onnxruntime-node` (both installed with `npm install`). The AI model is downloaded once
// (4 MB for the default one) and kept in ~/.cache/cutting-clean-data. Your photos are never sent anywhere.

import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import path from "node:path"

import {
  DEFAULTS,
  FRAMES,
  MODELS,
  cutoutName,
  effectiveBackground,
  formatBytes,
  inputSize,
  planOutput,
  resolveFrame,
  resolveModel,
  subjectBox,
  toAlpha,
  toTensorData,
  visibleRect,
} from "../shared/cutout.js"
import { DEFAULT_BUCKET, bucketSql } from "../shared/storage-sql.js"

const HELP = `
Cutting Clean Data: remove photo backgrounds on your own computer, for free.

  Cut out files or folders (originals are never touched; results go to ./cutouts):
    node scripts/cutout.mjs photos/ me.jpg

  ID photos on white, 2×2 inches:
    node scripts/cutout.mjs class-photos/ --bg white --frame 2x2 --model portrait

  Product photos: cropped square, cleaner edges:
    node scripts/cutout.mjs products/ --frame square --model quality

  Cut out and upload to a Supabase bucket:
    node scripts/cutout.mjs photos/ --upload --bucket cutouts --prefix team/

  Other:
    node scripts/cutout.mjs --download all      get the models now (to work offline later)
    node scripts/cutout.mjs --sql [--bucket cutouts --max-size 2MB --private --who own-folder]

Options
  --model <m>         ${Object.entries(MODELS)
    .map(([k, m]) => `${k} (${formatBytes(m.bytes)})`)
    .join(", ")}. Default: fast
  --bg <b>            transparent (default), a colour (white, "#1d4ed8"), blur, or a picture file
  --frame <f>         ${Object.keys(FRAMES).join(", ")} or a size like 800x600. Default: original
  --padding <0-40>    Space around the subject in percent, for every frame except original (default 8)
  --format <f>        webp (default: small, keeps transparency), png or jpeg
  --quality <1-100>   WebP / JPEG quality (default 90)
  --max-side <px>     Longest side of the working photo (default 2048, 0 = keep)
  --no-clean          Keep the mask exactly as the model gave it (faint leftovers included)
  --out <dir>         Where the cutouts go (default: cutouts)
  --prefix <folder/>  Folder inside the bucket (upload)
  --upsert            Overwrite files that already exist in the bucket (upload)

Supabase settings (only for --upload) come from the environment or a .env file:
  SUPABASE_URL=https://xxxx.supabase.co
  SUPABASE_KEY=...      the anon/publishable key is enough if your bucket policy allows uploads.
                        Never commit a secret key or put it in a website.
`

// ------------------------------------------------------------------ args

function parseArgs(argv) {
  const flags = { _: [] }
  const takesValue = new Set(["model", "bg", "frame", "padding", "format", "quality", "max-side", "out", "bucket", "prefix", "download", "max-size", "who", "mime-types"])
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith("--")) {
      flags._.push(a)
      continue
    }
    const [k, inline] = a.slice(2).split(/=(.*)/s)
    if (takesValue.has(k)) flags[k] = inline ?? argv[++i]
    else flags[k] = true
  }
  return flags
}

const args = parseArgs(process.argv.slice(2))
const log = (...m) => console.log(...m)
const fail = (msg) => {
  console.error(`\n  ✖ ${msg}\n`)
  process.exitCode = 1
}
const clamp = (n, lo, hi, fallback) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback)

const IMAGE_EXT = new Set("png jpg jpeg jfif webp avif bmp tif tiff gif".split(" "))
const MIME = { webp: "image/webp", png: "image/png", jpg: "image/jpeg" }

/** "800x600" -> { width: 800, height: 600 }; anything else is looked up by name. */
function parseFrame(input) {
  const m = /^(\d{2,5})\s*[x×]\s*(\d{2,5})$/i.exec(String(input || ""))
  if (m && !FRAMES[String(input).toLowerCase()]) return { width: Number(m[1]), height: Number(m[2]) }
  return resolveFrame(input || DEFAULTS.frame)
}

function readOptions() {
  const format = ["webp", "png", "jpeg"].includes(args.format === "jpg" ? "jpeg" : args.format) ? (args.format === "jpg" ? "jpeg" : args.format) : DEFAULTS.format
  return {
    modelKey: args.model || DEFAULTS.model,
    model: resolveModel(args.model || DEFAULTS.model),
    frame: parseFrame(args.frame),
    padding: clamp(Number(args.padding ?? DEFAULTS.padding * 100), 0, 40, 8) / 100,
    format,
    quality: clamp(Number(args.quality ?? DEFAULTS.quality * 100), 1, 100, 90),
    maxSide: args["max-side"] === undefined ? DEFAULTS.maxSide : Math.max(0, Number(args["max-side"]) || 0),
    clean: !args["no-clean"],
    background: effectiveBackground(args.bg === true ? undefined : args.bg, format),
  }
}

// ------------------------------------------------------------------ tools and models

async function load(name) {
  try {
    const m = await import(name)
    return m.default ?? m
  } catch {
    return null
  }
}

const modelDir = () => process.env.CUTOUT_MODELS || path.join(homedir(), ".cache", "cutting-clean-data")

/** The model file on disk, downloaded on first use. */
async function modelFile(key, model) {
  const file = path.join(modelDir(), `${String(key).replace(/[^a-z0-9_-]/gi, "_")}-${path.basename(new URL(model.url).pathname)}`)
  if (existsSync(file) && statSync(file).size > 0) return file
  mkdirSync(modelDir(), { recursive: true })
  process.stdout.write(`  Downloading the "${key}" model (${formatBytes(model.bytes || 0)}, once) … `)
  let res
  try {
    res = await fetch(model.url)
  } catch (e) {
    throw new Error(`couldn't download the model: ${e.cause?.code || e.message}. Are you online?`)
  }
  if (!res.ok) throw new Error(`couldn't download the model: HTTP ${res.status}`)
  const tmp = `${file}.part`
  writeFileSync(tmp, Buffer.from(await res.arrayBuffer()))
  renameSync(tmp, file)
  log("done")
  return file
}

// ------------------------------------------------------------------ cutting one photo

/**
 * @param {{ sharp: any, ort: any, session: any }} tools
 * @param {Buffer} input the photo file
 * @param {ReturnType<typeof readOptions>} o
 */
async function cutBuffer({ sharp, ort, session }, input, o) {
  // The working photo: turned the right way up, no bigger than maxSide, as plain RGBA bytes.
  let img = sharp(input, { failOn: "none" }).rotate()
  if (o.maxSide) img = img.resize({ width: o.maxSide, height: o.maxSide, fit: "inside", withoutEnlargement: true })
  const { data: rgba, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width
  const H = info.height
  const raw = { raw: { width: W, height: H, channels: 4 } }

  // What the model sees, and its answer.
  const size = inputSize(o.model, W, H)
  const small = await sharp(rgba, raw).removeAlpha().resize(size.width, size.height, { fit: "fill" }).raw().toBuffer()
  const tensor = new ort.Tensor("float32", toTensorData(small, size.width, size.height, o.model, 3), [1, 3, size.height, size.width])
  const out = (await session.run({ [session.inputNames[0]]: tensor }))[session.outputNames[0]]
  const mw = out.dims[out.dims.length - 1]
  const mh = out.dims[out.dims.length - 2]
  const alpha = toAlpha(out.data, mw * mh, { stretch: o.model.stretch, clean: o.clean })
  const box = subjectBox(alpha, mw, mh)

  // Stretch the mask over the photo and use it as the photo's opacity.
  const mask = await sharp(Buffer.from(alpha.buffer), { raw: { width: mw, height: mh, channels: 1 } })
    .resize(W, H, { fit: "fill" })
    .extractChannel(0)
    .raw()
    .toBuffer()
  const original = o.background === "blur" ? Buffer.from(rgba) : null
  for (let i = 0; i < W * H; i++) rgba[i * 4 + 3] = (rgba[i * 4 + 3] * mask[i] + 127) / 255

  // Place it in the frame.
  const plan = planOutput(W, H, box, o)
  const width = Math.max(1, Math.round(plan.width))
  const height = Math.max(1, Math.round(plan.height))
  const rect = visibleRect(plan, W, H)
  const place = (pixels) =>
    sharp(pixels, raw)
      .extract({ left: rect.source.x, top: rect.source.y, width: rect.source.width, height: rect.source.height })
      .resize(rect.dest.width, rect.dest.height, { fit: "fill" })

  const layers = []
  let canvas = { create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }
  const bg = o.background
  if (bg === "blur") {
    const sigma = Math.max(1, Math.max(width, height) * DEFAULTS.blur * 0.6)
    if (rect) layers.push({ input: await place(original).blur(sigma).png().toBuffer(), left: rect.dest.x, top: rect.dest.y })
  } else if (bg !== "transparent" && existsSync(bg) && statSync(bg).isFile()) {
    layers.push({ input: await sharp(bg).rotate().resize(width, height, { fit: "cover" }).png().toBuffer(), left: 0, top: 0 })
  } else if (bg !== "transparent") {
    canvas = { create: { width, height, channels: 4, background: bg } }
  }
  if (rect) layers.push({ input: await place(rgba).png().toBuffer(), left: rect.dest.x, top: rect.dest.y })

  let result
  try {
    result = sharp(canvas).composite(layers)
  } catch {
    throw new Error(`can't read the background "${bg}". Use transparent, blur, a colour like white or "#1d4ed8", or a picture file.`)
  }
  if (o.format === "png") result = result.png({ compressionLevel: 9 })
  else if (o.format === "jpeg") result = result.flatten({ background: "#ffffff" }).jpeg({ quality: o.quality, mozjpeg: true })
  else result = result.webp({ quality: o.quality, effort: 5 })
  const ext = o.format === "jpeg" ? "jpg" : o.format
  return { buf: await result.toBuffer(), ext, type: MIME[ext], width, height, found: !!box }
}

// ------------------------------------------------------------------ local files

function walk(target, root, out) {
  const st = statSync(target)
  if (st.isDirectory()) {
    for (const entry of readdirSync(target)) {
      if (entry.startsWith(".") || entry === "node_modules") continue
      walk(path.join(target, entry), root, out)
    }
  } else if (st.isFile()) {
    out.push({ abs: target, rel: path.relative(root, target) || path.basename(target) })
  }
}

function collect(inputs, outDir) {
  const files = []
  const outAbs = path.resolve(outDir)
  for (const input of inputs) {
    if (!existsSync(input)) {
      console.warn(`  ! not found: ${input}`)
      continue
    }
    const abs = path.resolve(input)
    walk(abs, statSync(abs).isDirectory() ? abs : path.dirname(abs), files)
  }
  return files.filter((f) => !f.abs.startsWith(outAbs + path.sep))
}

const extOf = (name) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] || "").toLowerCase()

async function getTools(o) {
  const sharp = await load("sharp")
  const ort = await load("onnxruntime-node")
  if (!sharp || !ort) return fail(`This needs ${!sharp ? "sharp" : "onnxruntime-node"}. Run: npm install`)
  const session = await ort.InferenceSession.create(await modelFile(o.modelKey, o.model))
  return { sharp, ort, session }
}

async function cutLocal() {
  let o
  try {
    o = readOptions()
  } catch (e) {
    return fail(e.message)
  }
  const outDir = args.out || "cutouts"
  const all = collect(args._, outDir)
  const files = all.filter((f) => IMAGE_EXT.has(extOf(f.rel)))
  if (!files.length) return fail(all.length ? "None of those files are photos (JPG, PNG, WebP, AVIF, …)." : "No files found. Give me photos or folders: node scripts/cutout.mjs photos/")

  const upload = args.upload ? supabaseConfig() : null
  if (args.upload && !upload) return
  log("")
  const tools = await getTools(o)
  if (!tools) return
  log(`\n  Cutting out ${files.length} photo(s) with the "${o.modelKey}" model → ${outDir}/${upload ? `, then uploading to "${upload.bucket}"` : ""}\n`)

  let done = 0
  let missed = 0
  let bytes = 0
  for (const f of files) {
    const relOut = path.join(path.dirname(f.rel), cutoutName(path.basename(f.rel), o.format === "jpeg" ? "jpg" : o.format))
    try {
      const started = Date.now()
      const r = await cutBuffer(tools, readFileSync(f.abs), o)
      const dest = path.join(outDir, relOut)
      mkdirSync(path.dirname(dest), { recursive: true })
      writeFileSync(dest, r.buf)
      done++
      bytes += r.buf.length
      if (!r.found) missed++
      log(`  ${r.found ? "✔" : "?"}  ${relOut}  · ${r.width}×${r.height}, ${formatBytes(r.buf.length)}, ${((Date.now() - started) / 1000).toFixed(1)}s${r.found ? "" : " · no subject found"}`)
      if (upload) {
        const key = `${upload.prefix}${relOut.split(path.sep).join("/")}`
        const res = await storage(upload, "POST", `object/${upload.bucket}/${encodePath(key)}`, r.buf, { "content-type": r.type, "x-upsert": args.upsert ? "true" : "false" })
        log(res.ok ? `       ↑ uploaded ${key}` : `       ✖ upload failed: ${await errorText(res)}`)
        if (!res.ok) process.exitCode = 1
      }
    } catch (e) {
      log(`  ✖  ${f.rel}  · ${e.message}`)
      process.exitCode = 1
    }
  }
  log(`\n  ${done} cutout(s), ${formatBytes(bytes)} in total, in ${path.resolve(outDir)} (your originals were not changed).`)
  if (missed) log(`  ${missed} had no clear subject. Try --model quality, or --model portrait for people.`)
  log("")
}

async function download() {
  const keys = args.download === true || args.download === "all" ? Object.keys(MODELS) : [args.download]
  log("")
  for (const key of keys) {
    let model
    try {
      model = resolveModel(key)
    } catch (e) {
      return fail(e.message)
    }
    const file = await modelFile(key, model)
    log(`  ✔  ${key}: ${file}`)
  }
  log("")
}

// ------------------------------------------------------------------ Supabase Storage (REST, no SDK needed)

function loadDotEnv() {
  if (!existsSync(".env")) return
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2")
  }
}

function supabaseConfig(bucket = args.bucket) {
  loadDotEnv()
  const rawUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!rawUrl || !key) return fail("Set SUPABASE_URL and SUPABASE_KEY (in your shell or a .env file). See --help.")
  if (!bucket) return fail("Which bucket? Add --bucket <name>.")
  let url
  try {
    url = new URL(/^https?:\/\//.test(rawUrl) ? rawUrl : `https://${rawUrl}`).origin
  } catch {
    return fail(`SUPABASE_URL doesn't look right: ${rawUrl}`)
  }
  let prefix = String(args.prefix || "").replace(/^\/+/, "")
  if (prefix && !prefix.endsWith("/")) prefix += "/"
  return { url, key: key.trim(), bucket, prefix }
}

const encodePath = (p) => p.split("/").map(encodeURIComponent).join("/")

function storage(cfg, method, route, body, headers = {}) {
  return fetch(`${cfg.url}/storage/v1/${route}`, {
    method,
    headers: { apikey: cfg.key, authorization: `Bearer ${cfg.key}`, "cache-control": "max-age=31536000", ...headers },
    body,
  })
}

async function errorText(res) {
  const text = await res.text().catch(() => "")
  try {
    const j = JSON.parse(text)
    return `${res.status} ${j.message || j.error || text}`
  } catch {
    return `${res.status} ${text.slice(0, 200)}`
  }
}

// ------------------------------------------------------------------ main

async function main() {
  if (args.help || args.h) return log(HELP)
  if (args.sql) {
    return process.stdout.write(
      bucketSql({
        bucket: args.bucket || DEFAULT_BUCKET.bucket,
        isPublic: !args.private,
        maxSize: args["max-size"] ?? DEFAULT_BUCKET.maxSize,
        mimeTypes: args["mime-types"] ?? DEFAULT_BUCKET.mimeTypes,
        who: args.who || DEFAULT_BUCKET.who,
      }),
    )
  }
  if (args.download) return download()
  if (!args._.length) return log(HELP)
  return cutLocal()
}

main().catch((e) => fail(e.message))
