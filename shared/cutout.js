// Cutting Clean Data: remove the background of a photo in the browser, for free.
//
// One file. Copy it into any web app (React, Vue, Svelte, plain JS). Nothing to install and no API key:
// the first call downloads a small open-source AI model (4 MB by default) and the ONNX Runtime that runs it,
// and the browser keeps both for next time. The photo never leaves the device.
//
//   import { removeBackground, uploadCutout } from "./cutout.js"
//   const result = await removeBackground(file)                       // { file, width, height, found, note, ... }
//   const idPhoto = await removeBackground(file, { background: "#ffffff", frame: "2x2" })
//   await uploadCutout(supabase, "cutouts", "avatars/", file)         // cut + upload in one call
//
// Two steps, if you want to try several looks without running the model again:
//   const cut = await segment(file)                                   // the slow part (the AI model)
//   const onWhite = await compose(cut, { background: "#fff" })        // instant
//   const sticker = await compose(cut, { frame: "subject" })          // instant

/** The models. All are open source with licences that allow any use (see the docs for credits). */
export const MODELS = Object.freeze({
  /** U²-Net-P. Tiny and quick, works on people, pets, products and objects. Edges are a little soft. */
  fast: Object.freeze({
    label: "Fast",
    bytes: 4574861,
    url: "https://huggingface.co/BritishWerewolf/U-2-Netp/resolve/main/onnx/model.onnx",
    size: 320,
    fit: "square",
    mean: [0.485, 0.456, 0.406],
    std: [0.229, 0.224, 0.225],
    stretch: true,
    license: "Apache-2.0",
  }),
  /** ORMBG. Works at 1024px, so edges are much cleaner. Best on people; good on clear single objects. */
  quality: Object.freeze({
    label: "Quality",
    bytes: 44315205,
    url: "https://huggingface.co/onnx-community/ormbg-ONNX/resolve/main/onnx/model_quantized.onnx",
    size: 1024,
    fit: "square",
    mean: [0, 0, 0],
    std: [1, 1, 1],
    stretch: false,
    license: "Apache-2.0",
  }),
  /** MODNet. Made for portraits: keeps loose hair. Not for objects. */
  portrait: Object.freeze({
    label: "Portrait",
    bytes: 25888640,
    url: "https://huggingface.co/Xenova/modnet/resolve/main/onnx/model.onnx",
    size: 512,
    fit: "short",
    mean: [0.5, 0.5, 0.5],
    std: [0.5, 0.5, 0.5],
    stretch: false,
    license: "Apache-2.0",
  }),
})

/** Output frames. `width`/`height` in pixels are the print size at 300 dpi; without them the size follows the subject. */
export const FRAMES = Object.freeze({
  original: Object.freeze({ label: "Original size" }),
  subject: Object.freeze({ label: "Crop to subject" }),
  square: Object.freeze({ label: "Square", aspect: 1 }),
  "2x2": Object.freeze({ label: "2×2 in ID", width: 600, height: 600 }),
  "1x1": Object.freeze({ label: "1×1 in ID", width: 300, height: 300 }),
  passport: Object.freeze({ label: "Passport 35×45 mm", width: 413, height: 531 }),
})

/** Default options. Every one can be overridden per call. */
export const DEFAULTS = Object.freeze({
  /** "fast" (4 MB), "quality" (42 MB), "portrait" (25 MB), or your own { url, size, fit, mean, std, stretch }. */
  model: "fast",
  /** "transparent", any CSS colour ("#ffffff", "royalblue"), "blur" (the photo itself, blurred), or an image (Blob / ImageBitmap / <img>). */
  background: "transparent",
  /** A key of FRAMES ("original", "subject", "square", "2x2", "1x1", "passport") or { width, height } in pixels. */
  frame: "original",
  /** Empty space around the subject for every frame except "original", as a part of the frame (0.08 = 8%). */
  padding: 0.08,
  /** "webp" (small, keeps transparency), "png" (lossless, big) or "jpeg" (no transparency: gets a white background). */
  format: "webp",
  /** Quality 0..1 for WebP and JPEG. */
  quality: 0.9,
  /** Longest side of the working photo in pixels. Phone photos are ~4000px; 2048 is plenty and keeps files small. 0 = keep. */
  maxSide: 2048,
  /** Tidy the mask: wipe faint leftovers of the background and make the subject fully solid. */
  clean: true,
  /** How strong the "blur" background is, as a part of the frame's longest side. */
  blur: 0.02,
})

/** Where the runtime comes from. Pass `ort` in the options to use your own copy (npm i onnxruntime-web). */
export const ORT_VERSION = "1.31.1"
const ORT_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`
const CACHE_NAME = "cutting-clean-data-models-v1"
const MIME = { webp: "image/webp", png: "image/png", jpeg: "image/jpeg" }

// ------------------------------------------------------------------ small helpers (no browser needed; the CLI uses them too)

/** "holiday.PNG" + "webp" -> "holiday-cutout.webp" */
export function cutoutName(name, ext, suffix = "-cutout") {
  const base = String(name || "photo").replace(/\.[a-z0-9]+$/i, "")
  return `${base}${suffix}.${ext}`
}

/** 1536 -> "1.50 KB", 5_400_000 -> "5.15 MB" */
export function formatBytes(n) {
  n = Number(n) || 0
  if (n < 1024) return `${n} B`
  const units = ["KB", "MB", "GB", "TB"]
  let i = -1
  do {
    n /= 1024
    i++
  } while (n >= 1024 && i < units.length - 1)
  return `${n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)} ${units[i]}`
}

/** Width/height that fit inside maxSide on the longest side (never upscales). */
export function fitSize(width, height, maxSide) {
  if (!maxSide || (width <= maxSide && height <= maxSide)) return { width, height }
  const scale = maxSide / Math.max(width, height)
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** A model by key ("fast") or a custom model object. Throws on an unknown key. */
export function resolveModel(model) {
  const m = typeof model === "string" ? MODELS[model] : model
  if (!m || !m.url) throw new Error(`Unknown model "${model}". Use one of: ${Object.keys(MODELS).join(", ")}.`)
  return { size: 320, fit: "square", mean: [0, 0, 0], std: [1, 1, 1], stretch: false, ...m }
}

/** A frame by key ("2x2") or { width, height } / { aspect }. Throws on an unknown key. */
export function resolveFrame(frame) {
  if (frame && typeof frame === "object") return frame
  const key = String(frame || "original").toLowerCase()
  if (!FRAMES[key]) throw new Error(`Unknown frame "${frame}". Use one of: ${Object.keys(FRAMES).join(", ")}.`)
  return { key, ...FRAMES[key] }
}

/**
 * The size the model wants to see a photo at.
 * "square" models take size×size (the photo is squashed; the mask is stretched back afterwards).
 * "short" models keep the shape: the shorter side becomes `size`, both sides are multiples of 32.
 */
export function inputSize(model, width, height) {
  if (model.fit !== "short") return { width: model.size, height: model.size }
  const scale = Math.min(model.size / Math.min(width, height), (model.size * 2) / Math.max(width, height))
  const snap = (v) => Math.max(32, Math.round((v * scale) / 32) * 32)
  return { width: snap(width), height: snap(height) }
}

/** Pixels (RGBA or RGB bytes) -> the numbers the model reads: planar R, G, B, each (value / 255 - mean) / std. */
export function toTensorData(pixels, width, height, model, channels = 4) {
  const n = width * height
  const out = new Float32Array(n * 3)
  for (let c = 0; c < 3; c++) {
    const mean = model.mean[c]
    const std = model.std[c]
    const plane = c * n
    for (let i = 0; i < n; i++) out[plane + i] = (pixels[i * channels + c] / 255 - mean) / std
  }
  return out
}

/**
 * The model's answer (one number per pixel, about 0 = background .. 1 = subject) -> opacity bytes 0..255.
 * `stretch` spreads the answer over the full range first (U²-Net needs this).
 * `clean` wipes anything under 5% and makes anything over 95% solid, so no faint haze is left behind.
 */
export function toAlpha(values, count, { stretch = false, clean = true } = {}) {
  let lo = 0
  let span = 1
  if (stretch) {
    let hi = -Infinity
    lo = Infinity
    for (let i = 0; i < count; i++) {
      const v = values[i]
      if (v < lo) lo = v
      if (v > hi) hi = v
    }
    span = hi - lo || 1
  }
  const from = clean ? 0.05 : 0
  const to = clean ? 0.95 : 1
  const out = new Uint8ClampedArray(count)
  for (let i = 0; i < count; i++) {
    const v = ((values[i] - lo) / span - from) / (to - from)
    out[i] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255)
  }
  return out
}

/**
 * Where the subject is in a mask. Numbers are parts of the photo (0..1), so they work at any size.
 * @returns {{ x: number, y: number, width: number, height: number, coverage: number } | null} null when nothing was found
 */
export function subjectBox(alpha, width, height, threshold = 64) {
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  let count = 0
  for (let y = 0; y < height; y++) {
    const row = y * width
    for (let x = 0; x < width; x++) {
      if (alpha[row + x] > threshold) {
        count++
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  const coverage = count / (width * height)
  if (coverage < 0.002) return null
  return { x: x0 / width, y: y0 / height, width: (x1 - x0 + 1) / width, height: (y1 - y0 + 1) / height, coverage }
}

/**
 * Decides the size of the result and where the photo is drawn in it.
 * The whole photo is drawn at (dx, dy), scaled by `scale`; whatever falls outside the frame is cut off.
 *  - "original": the photo as it is.
 *  - "subject":  cropped around the subject, with padding.
 *  - a shape or a size ("square", "2x2", { width, height }): the subject is fitted inside with padding and centred.
 *    A subject that runs off the bottom of the photo (head and shoulders) stays standing on the bottom edge,
 *    which is what an ID photo needs.
 */
export function planOutput(srcWidth, srcHeight, box, options = {}) {
  const frame = resolveFrame(options.frame)
  const pad = Math.min(0.4, Math.max(0, options.padding ?? DEFAULTS.padding))
  const maxSide = options.maxSide ?? DEFAULTS.maxSide
  const isOriginal = !frame.width && !frame.aspect && frame.key !== "subject"
  if (isOriginal || !box) {
    if (frame.width && frame.height) {
      // Nothing found: show the whole photo inside the asked size.
      const scale = Math.min(frame.width / srcWidth, frame.height / srcHeight)
      return { width: frame.width, height: frame.height, scale, dx: (frame.width - srcWidth * scale) / 2, dy: (frame.height - srcHeight * scale) / 2 }
    }
    return { width: srcWidth, height: srcHeight, scale: 1, dx: 0, dy: 0 }
  }

  const bx = box.x * srcWidth
  const by = box.y * srcHeight
  const bw = Math.max(1, box.width * srcWidth)
  const bh = Math.max(1, box.height * srcHeight)
  const standing = box.y + box.height >= 0.985 // the subject is cut off by the bottom of the photo

  let width
  let height
  if (frame.width && frame.height) {
    width = frame.width
    height = frame.height
  } else {
    // No pixel size given: keep the photo's own detail (scale 1), then cap at maxSide.
    const aspect = frame.aspect || null
    const w = bw / (1 - 2 * pad)
    const h = bh / (1 - (standing ? pad : 2 * pad))
    width = aspect ? Math.max(w, h * aspect) : w
    height = aspect ? width / aspect : h
    const fitted = fitSize(Math.round(width), Math.round(height), maxSide)
    width = fitted.width
    height = fitted.height
  }

  const roomW = width * (1 - 2 * pad)
  const roomH = height * (1 - (standing ? pad : 2 * pad))
  const scale = Math.min(roomW / bw, roomH / bh)
  const dx = width / 2 - (bx + bw / 2) * scale
  const dy = standing ? height - (by + bh) * scale : height * pad + (roomH - bh * scale) / 2 - by * scale
  return { width, height, scale, dx, dy }
}

/**
 * The part of the photo that is visible in a plan, as whole-pixel rectangles: `source` in the photo, `dest` in the result.
 * (A canvas clips by itself; tools that can't draw outside their edges, like sharp, need this.)
 */
export function visibleRect(plan, srcWidth, srcHeight) {
  const left = Math.max(0, Math.round(plan.dx))
  const top = Math.max(0, Math.round(plan.dy))
  const right = Math.min(plan.width, Math.round(plan.dx + srcWidth * plan.scale))
  const bottom = Math.min(plan.height, Math.round(plan.dy + srcHeight * plan.scale))
  if (right <= left || bottom <= top) return null
  const sx = Math.min(srcWidth - 1, Math.max(0, Math.round((left - plan.dx) / plan.scale)))
  const sy = Math.min(srcHeight - 1, Math.max(0, Math.round((top - plan.dy) / plan.scale)))
  const sw = Math.max(1, Math.min(srcWidth - sx, Math.round((right - left) / plan.scale)))
  const sh = Math.max(1, Math.min(srcHeight - sy, Math.round((bottom - top) / plan.scale)))
  return { source: { x: sx, y: sy, width: sw, height: sh }, dest: { x: left, y: top, width: right - left, height: bottom - top } }
}

/** "jpeg" can't be see-through, so a transparent background becomes white. Returns the background to really use. */
export function effectiveBackground(background, format) {
  const bg = background ?? "transparent"
  return format === "jpeg" && (bg === "transparent" || bg === "none" || bg === "") ? "#ffffff" : bg === "none" || bg === "" ? "transparent" : bg
}

// ------------------------------------------------------------------ browser: the model

let ortPromise
/** Loads ONNX Runtime Web (once). By default from jsDelivr, at a pinned version. */
async function getOrt(o) {
  if (o.ort) return o.ort
  ortPromise ||= import(/* @vite-ignore */ /* webpackIgnore: true */ /* turbopackIgnore: true */ `${ORT_BASE}ort.wasm.min.mjs`).then(
    (m) => {
      const ort = m.InferenceSession ? m : m.default
      ort.env.wasm.wasmPaths = ORT_BASE
      return ort
    },
    (e) => {
      ortPromise = undefined
      throw new Error(`Couldn't load the AI runtime (${e?.message || e}). Check your connection and try again.`)
    },
  )
  return ortPromise
}

/** Downloads a model, or takes it from the browser's cache. onProgress(loadedBytes, totalBytes). */
async function fetchModel(model, onProgress) {
  let cache
  try {
    cache = await caches.open(CACHE_NAME)
    const hit = await cache.match(model.url)
    if (hit) return new Uint8Array(await hit.arrayBuffer())
  } catch {
    // No Cache Storage (private window, file://, old browser): just download.
  }
  const res = await fetch(model.url)
  if (!res.ok) throw new Error(`Couldn't download the model (${res.status}).`)
  const total = Number(res.headers.get("content-length")) || model.bytes || 0
  let bytes
  if (res.body && onProgress) {
    const reader = res.body.getReader()
    const chunks = []
    let loaded = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      loaded += value.length
      onProgress(loaded, Math.max(total, loaded))
    }
    bytes = new Uint8Array(loaded)
    let at = 0
    for (const c of chunks) {
      bytes.set(c, at)
      at += c.length
    }
  } else {
    bytes = new Uint8Array(await res.arrayBuffer())
  }
  try {
    await cache?.put(model.url, new Response(bytes, { headers: { "content-type": "application/octet-stream" } }))
  } catch {
    // Storage full or blocked: it still works, the model is just downloaded again next time.
  }
  return bytes
}

const sessions = new Map()
/**
 * Gets a model ready (download + start). Call it early, e.g. when your upload dialog opens, so the first cut is quick.
 * @param {keyof typeof MODELS | object} [model]
 * @param {{ onProgress?: (info: { stage: string, loaded?: number, total?: number }) => void, ort?: any }} [options]
 */
export function preloadModel(model = DEFAULTS.model, options = {}) {
  const m = resolveModel(model)
  let entry = sessions.get(m.url)
  if (!entry) {
    entry = { listeners: new Set(), queue: Promise.resolve() }
    const tell = (info) => entry.listeners.forEach((fn) => fn(info))
    entry.ready = (async () => {
      tell({ stage: "runtime" })
      const [ort, bytes] = await Promise.all([getOrt(options), fetchModel(m, (loaded, total) => tell({ stage: "download", loaded, total }))])
      tell({ stage: "start" })
      const session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"], graphOptimizationLevel: "all" })
      return { ort, session }
    })()
    entry.ready.catch(() => sessions.delete(m.url)) // a failed download can be tried again
    sessions.set(m.url, entry)
  }
  if (options.onProgress) {
    entry.listeners.add(options.onProgress)
    entry.ready.finally(() => entry.listeners.delete(options.onProgress)).catch(() => {})
  }
  return entry.ready.then(() => undefined)
}

/** Runs the model on pixels. One photo at a time per model (the runtime can't do two at once). */
async function infer(model, tensorData, width, height, o) {
  await preloadModel(model, o)
  const entry = sessions.get(model.url)
  const run = entry.queue.then(async () => {
    const { ort, session } = await entry.ready
    const input = new ort.Tensor("float32", tensorData, [1, 3, height, width])
    const outputs = await session.run({ [session.inputNames[0]]: input })
    const out = outputs[session.outputNames[0]]
    const dims = out.dims
    return { data: out.data, width: dims[dims.length - 1], height: dims[dims.length - 2] }
  })
  entry.queue = run.catch(() => {})
  return run
}

// ------------------------------------------------------------------ browser: cut and compose

function makeCanvas(width, height) {
  return typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(width, height) : Object.assign(document.createElement("canvas"), { width, height })
}

function canvasToBlob(canvas, type, quality) {
  if (canvas.convertToBlob) return canvas.convertToBlob({ type, quality })
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/**
 * Step 1, the slow part: finds the subject. Returns a "cut" you can give to compose() as many times as you like.
 * @param {File|Blob} input a photo (JPG, PNG, WebP, ...)
 * @param {Partial<typeof DEFAULTS> & { name?: string, onProgress?: Function, ort?: any }} [options]
 */
export async function segment(input, options = {}) {
  const o = { ...DEFAULTS, ...options }
  const model = resolveModel(o.model)
  const tell = (info) => o.onProgress?.(info)

  let bitmap
  try {
    bitmap = await createImageBitmap(input, { imageOrientation: "from-image" })
  } catch {
    throw new Error("This file isn't a picture the browser can open. Try a JPG, PNG or WebP.")
  }
  // Keep a working copy no bigger than maxSide; a 12-megapixel original would only waste memory.
  const { width, height } = fitSize(bitmap.width, bitmap.height, o.maxSide)
  const image = makeCanvas(width, height)
  const ictx = image.getContext("2d")
  ictx.imageSmoothingQuality = "high"
  ictx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()

  const size = inputSize(model, width, height)
  const small = makeCanvas(size.width, size.height)
  const sctx = small.getContext("2d", { willReadFrequently: true })
  sctx.imageSmoothingQuality = "high"
  sctx.drawImage(image, 0, 0, size.width, size.height)
  const pixels = sctx.getImageData(0, 0, size.width, size.height).data

  await preloadModel(model, o)
  tell({ stage: "cutting" })
  const out = await infer(model, toTensorData(pixels, size.width, size.height, model), size.width, size.height, o)
  const alpha = toAlpha(out.data, out.width * out.height, { stretch: model.stretch, clean: o.clean })
  const box = subjectBox(alpha, out.width, out.height)

  // The mask as a small picture: black, with the opacity the model gave. compose() stretches it over the photo.
  const mask = makeCanvas(out.width, out.height)
  const rgba = new Uint8ClampedArray(out.width * out.height * 4)
  for (let i = 0; i < alpha.length; i++) rgba[i * 4 + 3] = alpha[i]
  mask.getContext("2d").putImageData(new ImageData(rgba, out.width, out.height), 0, 0)

  tell({ stage: "done" })
  return {
    image,
    mask,
    alpha,
    width,
    height,
    box,
    found: !!box,
    name: o.name || input.name || "photo",
    bytes: input.size || 0,
    model: typeof o.model === "string" ? o.model : "custom",
  }
}

async function toDrawable(background) {
  if (typeof Blob !== "undefined" && background instanceof Blob) return createImageBitmap(background, { imageOrientation: "from-image" })
  return background
}

/**
 * Step 2, instant: turns a cut into a finished picture. Call it again with other options for another look.
 * @param {Awaited<ReturnType<typeof segment>>} cut
 * @param {Partial<typeof DEFAULTS>} [options]
 */
export async function compose(cut, options = {}) {
  const o = { ...DEFAULTS, ...options }
  const format = MIME[o.format] ? o.format : "webp"
  const background = effectiveBackground(o.background, format)
  const plan = planOutput(cut.width, cut.height, cut.box, o)
  const W = Math.max(1, Math.round(plan.width))
  const H = Math.max(1, Math.round(plan.height))
  const dw = cut.width * plan.scale
  const dh = cut.height * plan.scale

  // The subject on its own: the photo, kept only where the mask is solid.
  const layer = makeCanvas(W, H)
  const lctx = layer.getContext("2d")
  lctx.imageSmoothingQuality = "high"
  lctx.drawImage(cut.image, plan.dx, plan.dy, dw, dh)
  lctx.globalCompositeOperation = "destination-in"
  lctx.drawImage(cut.mask, plan.dx, plan.dy, dw, dh)

  const canvas = makeCanvas(W, H)
  const ctx = canvas.getContext("2d")
  ctx.imageSmoothingQuality = "high"
  if (background === "blur") {
    const radius = Math.max(2, Math.round(Math.max(W, H) * o.blur))
    if ("filter" in ctx) {
      ctx.filter = `blur(${radius}px)`
      // Drawn a little larger, so the blur doesn't fade out at the edges.
      ctx.drawImage(cut.image, plan.dx - radius * 2, plan.dy - radius * 2, dw + radius * 4, dh + radius * 4)
      ctx.filter = "none"
    } else {
      // No canvas filters (older Safari): shrinking and stretching back gives a soft picture too.
      const tiny = makeCanvas(Math.max(1, Math.round(W / (radius * 2))), Math.max(1, Math.round(H / (radius * 2))))
      tiny.getContext("2d").drawImage(cut.image, (plan.dx / W) * tiny.width, (plan.dy / H) * tiny.height, (dw / W) * tiny.width, (dh / H) * tiny.height)
      ctx.drawImage(tiny, 0, 0, W, H)
    }
  } else if (typeof background === "string") {
    if (background !== "transparent") {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, W, H)
    }
  } else if (background) {
    // A picture as the new background, covering the whole frame.
    const img = await toDrawable(background)
    const iw = img.width || img.naturalWidth
    const ih = img.height || img.naturalHeight
    const s = Math.max(W / iw, H / ih)
    ctx.drawImage(img, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s)
  }
  ctx.drawImage(layer, 0, 0)

  let blob = await canvasToBlob(canvas, MIME[format], o.quality)
  if (!blob || blob.type !== MIME[format]) blob = await canvasToBlob(canvas, MIME.png) // e.g. a browser that can't write WebP
  if (!blob) throw new Error("This browser can't save pictures.")
  const ext = blob.type === MIME.jpeg ? "jpg" : blob.type === MIME.png ? "png" : "webp"
  const file = new File([blob], cutoutName(cut.name, ext), { type: blob.type, lastModified: Date.now() })
  const look = background === "transparent" ? "transparent" : background === "blur" ? "blurred background" : typeof background === "string" ? `on ${background}` : "new background"
  return {
    file,
    name: file.name,
    type: file.type,
    width: W,
    height: H,
    before: cut.bytes,
    after: file.size,
    found: cut.found,
    box: cut.box,
    model: cut.model,
    note: cut.found ? `${W}×${H} ${ext.toUpperCase()}, ${look}` : "Couldn't find a subject. Try another model or a clearer photo.",
  }
}

/**
 * Removes the background of one photo. Shorthand for compose(await segment(file, options), options).
 * @param {File|Blob} input
 * @param {Partial<typeof DEFAULTS> & { name?: string, onProgress?: Function, ort?: any }} [options]
 */
export async function removeBackground(input, options = {}) {
  return compose(await segment(input, options), options)
}

// ------------------------------------------------------------------ browser: upload to Supabase Storage

/**
 * Removes the background, then uploads the result with supabase-js.
 * @param {import("@supabase/supabase-js").SupabaseClient} supabase
 * @param {string} bucket  e.g. "cutouts"
 * @param {string} path    a folder ending in "/" (the new file name is added) or a full path
 * @param {File|Blob} file
 * @param {Partial<typeof DEFAULTS> & { upsert?: boolean, cacheControl?: string }} [options]
 */
export async function uploadCutout(supabase, bucket, path, file, options = {}) {
  const result = await removeBackground(file, options)
  let target = String(path || "")
  const ext = result.name.split(".").pop()
  if (!target || target.endsWith("/")) target += result.name // "avatars/" -> "avatars/me-cutout.webp"
  else target = `${target.replace(/\.[a-z0-9]+$/i, "")}.${ext}` // "avatars/me.png" -> "avatars/me.webp"

  const { data, error } = await supabase.storage.from(bucket).upload(target, result.file, {
    contentType: result.type,
    cacheControl: options.cacheControl ?? "31536000",
    upsert: options.upsert ?? false,
  })
  if (error) throw error
  const { data: pub } = supabase.storage.from(bucket).getPublicUrl(data.path)
  return { path: data.path, publicUrl: pub.publicUrl, result }
}
