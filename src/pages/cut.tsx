import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { CheckCircle2, ChevronDown, CloudUpload, Download, Droplets, ImageIcon, Loader2, Pipette, ShieldCheck, Trash2, Upload, X, XCircle } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { client, explainUploadError, inspectKey, normalizeUrl } from "@/lib/upload"
import { cn } from "@/lib/utils"
import { FRAMES, MODELS, compose, formatBytes, segment, type Cut, type CutoutResult, type FrameKey, type ModelKey, type Progress } from "@shared/cutout.js"

type BgKind = "transparent" | "color" | "blur" | "image"
type Settings = { model: ModelKey; bg: BgKind; color: string; frame: FrameKey; format: "webp" | "png" | "jpeg"; padding: number }
type Conn = { url: string; key: string; bucket: string; folder: string; upsert: boolean }
type UploadState = { state: "uploading" | "done" | "error"; message?: string; url?: string; path?: string }
type Item = {
  id: string
  original: File
  before: string
  run: number
  cut?: Cut
  result?: CutoutResult
  after?: string
  error?: string
  upload?: UploadState
  open?: boolean
}

const SETTINGS_KEY = "ccd:settings"
const CONN_KEY = "ccd:conn"
const DEFAULT_SETTINGS: Settings = { model: "fast", bg: "transparent", color: "#ffffff", frame: "original", format: "webp", padding: 8 }
const SWATCHES = [
  ["#ffffff", "White"],
  ["#1d4ed8", "Blue"],
  ["#dc2626", "Red"],
] as const
const MODEL_NOTES: Record<ModelKey, string> = {
  fast: "People, pets, products, objects. Start here.",
  quality: "Cleaner edges. Best on people, good on single objects. Slower.",
  portrait: "People only. Keeps loose hair.",
}
const FRAME_NOTES: Record<FrameKey, string> = {
  original: "Same size as the photo",
  subject: "Tight, with a little space",
  square: "Avatars, product shots",
  "2x2": "600×600 px at 300 dpi",
  "1x1": "300×300 px at 300 dpi",
  passport: "413×531 px at 300 dpi",
}
const IMAGE_NAME = /\.(png|jpe?g|jfif|webp|avif|bmp|gif)$/i

function load<T>(key: string, fallback: T): T {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key) || "{}") }
  } catch {
    return fallback
  }
}

const uid = () => Math.random().toString(36).slice(2, 10)
const isPhoto = (f: File) => (f.type.startsWith("image/") && f.type !== "image/svg+xml") || IMAGE_NAME.test(f.name)

function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-full bg-secondary p-1">
      {options.map(([v, text]) => (
        <button
          key={String(v)}
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={cn(
            "flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
            value === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

/** Drag the handle to compare the original (left) with the cutout (right). */
function Compare({ before, after }: { before: string; after: string }) {
  const [pos, setPos] = useState(50)
  return (
    <div className="checker relative overflow-hidden rounded-[16px] select-none">
      <img src={after} alt="Cutout" className="block max-h-[62vh] w-full object-contain" />
      <img src={before} alt="Original" className="absolute inset-0 h-full w-full object-contain" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
      <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,.25)]" style={{ left: `${pos}%` }} />
      <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">Original</span>
      <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">Cutout</span>
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label="Compare original and cutout"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  )
}

function download(file: File) {
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement("a"), { href: url, download: file.name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function modelStatus(p: Progress | null, ready: boolean) {
  if (p?.stage === "download" && p.total) return `Downloading the model: ${formatBytes(p.loaded || 0)} of ${formatBytes(p.total)}`
  if (p?.stage === "runtime" || p?.stage === "download") return "Getting the model…"
  if (p?.stage === "start") return "Starting the model…"
  if (ready) return "Ready. Saved in this browser for next time."
  return "Downloaded on first use, then kept by your browser."
}

export default function CutPage() {
  const [params] = useSearchParams()
  const [settings, setSettings] = useState<Settings>(() => {
    const s = load(SETTINGS_KEY, DEFAULT_SETTINGS)
    // Links like /cut?frame=2x2&bg=white&model=portrait open the page ready for a job.
    const model = params.get("model")
    const frame = params.get("frame")
    const bg = params.get("bg")
    if (model && model in MODELS) s.model = model as ModelKey
    if (frame && frame in FRAMES) s.frame = frame as FrameKey
    if (bg === "transparent" || bg === "blur") s.bg = bg
    else if (bg) Object.assign(s, { bg: "color", color: bg === "white" ? "#ffffff" : bg === "blue" ? "#1d4ed8" : bg === "red" ? "#dc2626" : /^#[0-9a-f]{6}$/i.test(bg) ? bg : s.color })
    if (!(s.model in MODELS)) s.model = DEFAULT_SETTINGS.model
    if (!(s.frame in FRAMES)) s.frame = DEFAULT_SETTINGS.frame
    if (s.bg === "image") s.bg = "transparent" // the picture itself isn't saved
    return s
  })
  const [conn, setConn] = useState<Conn>(() => load(CONN_KEY, { url: "", key: "", bucket: "cutouts", folder: "", upsert: false }))
  const [items, setItems] = useState<Item[]>([])
  const [bgImage, setBgImage] = useState<ImageBitmap | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [ready, setReady] = useState<Partial<Record<ModelKey, boolean>>>({})
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const bgInput = useRef<HTMLInputElement>(null)
  const itemsRef = useRef(items)
  itemsRef.current = items
  const modelRef = useRef(settings.model)
  modelRef.current = settings.model

  useEffect(() => localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)), [settings])
  useEffect(() => localStorage.setItem(CONN_KEY, JSON.stringify(conn)), [conn])

  /** How the cutout is finished. Changing these is instant: the model doesn't run again. */
  const look = useMemo(
    () => ({
      background: settings.bg === "color" ? settings.color : settings.bg === "image" ? (bgImage ?? "transparent") : settings.bg,
      frame: settings.frame,
      padding: settings.padding / 100,
      format: settings.format,
    }),
    [settings.bg, settings.color, settings.frame, settings.padding, settings.format, bgImage],
  )
  const lookRef = useRef(look)
  lookRef.current = look
  const lookVersion = useRef(0)

  /** Turns a cut into a picture with the current look, and shows it. */
  const finish = useCallback(async (id: string, run: number, cut: Cut) => {
    let version: number
    let result: CutoutResult
    do {
      version = lookVersion.current
      result = await compose(cut, lookRef.current)
    } while (version !== lookVersion.current) // the look changed meanwhile: do it again
    setItems((list) =>
      list.map((x) => {
        if (x.id !== id || x.run !== run) return x
        if (x.after) URL.revokeObjectURL(x.after)
        return { ...x, cut, result, after: URL.createObjectURL(result.file), error: undefined, upload: undefined }
      }),
    )
  }, [])

  /** Runs the model on the given items, one after another. Results for a model that was switched away from are dropped. */
  const runModel = useCallback(
    async (targets: Item[]) => {
      for (const it of targets) {
        const model = modelRef.current
        if (!itemsRef.current.some((x) => x.id === it.id && x.run === it.run)) continue
        try {
          const cut = await segment(it.original, { model, onProgress: setProgress })
          setReady((r) => (r[model] ? r : { ...r, [model]: true }))
          await finish(it.id, it.run, cut)
        } catch (e) {
          const error = (e as Error)?.message || String(e)
          setItems((list) => list.map((x) => (x.id === it.id && x.run === it.run ? { ...x, error } : x)))
        } finally {
          setProgress(null)
        }
      }
    },
    [finish],
  )

  // Another model: every photo is cut again.
  const firstModel = useRef(true)
  useEffect(() => {
    if (firstModel.current) {
      firstModel.current = false
      return
    }
    const next = itemsRef.current.map((x) => ({ ...x, run: x.run + 1, cut: undefined, result: undefined, error: undefined, upload: undefined }))
    itemsRef.current = next
    setItems(next)
    runModel(next)
  }, [settings.model, runModel])

  // Another look: only the last, quick step is done again.
  const firstLook = useRef(true)
  useEffect(() => {
    if (firstLook.current) {
      firstLook.current = false
      return
    }
    lookVersion.current++
    const t = setTimeout(() => itemsRef.current.forEach((x) => x.cut && finish(x.id, x.run, x.cut)), 120)
    return () => clearTimeout(t)
  }, [look, finish])

  const add = useCallback(
    (files: FileList | File[]) => {
      const all = Array.from(files).filter((f) => f.size > 0)
      const list = all.filter(isPhoto)
      if (all.length > list.length) toast.error(`${all.length - list.length} file(s) skipped: only photos (JPG, PNG, WebP…) can be cut out.`)
      if (!list.length) return
      const fresh: Item[] = list.map((original, n) => ({ id: uid(), original, run: 0, before: URL.createObjectURL(original), open: n === 0 }))
      const next = [...fresh, ...itemsRef.current.map((x) => ({ ...x, open: false }))]
      itemsRef.current = next
      setItems(next)
      runModel(fresh)
    },
    [runModel],
  )

  // Paste a picture straight from the clipboard.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files || [])
      if (files.length) add(files.map((f, n) => (f.name === "image.png" ? new File([f], `pasted-${Date.now()}-${n}.png`, { type: f.type }) : f)))
    }
    window.addEventListener("paste", onPaste)
    return () => window.removeEventListener("paste", onPaste)
  }, [add])

  // Free object URLs when leaving the page.
  useEffect(
    () => () =>
      itemsRef.current.forEach((x) => {
        URL.revokeObjectURL(x.before)
        if (x.after) URL.revokeObjectURL(x.after)
      }),
    [],
  )

  const remove = (id: string) =>
    setItems((xs) =>
      xs.filter((x) => {
        if (x.id !== id) return true
        URL.revokeObjectURL(x.before)
        if (x.after) URL.revokeObjectURL(x.after)
        return false
      }),
    )
  const clear = () => itemsRef.current.forEach((x) => remove(x.id))
  const toggle = (id: string) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, open: !x.open } : x)))

  const pickBackground = async (file?: File) => {
    if (!file) return
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
      bgImage?.close()
      setBgImage(bitmap)
      set("bg", "image")
    } catch {
      toast.error("That file isn't a picture the browser can open.")
    }
  }

  const done = items.filter((x) => x.result)
  const busy = items.filter((x) => !x.result && !x.error).length
  const total = done.reduce((s, x) => s + x.result!.after, 0)

  const url = normalizeUrl(conn.url)
  const keyCheck = conn.key ? inspectKey(conn.key) : null
  const canUpload = !!url && !!keyCheck?.ok && !!conn.bucket.trim() && done.length > 0 && !busy

  const uploadAll = async () => {
    if (!canUpload || !url) return
    setUploading(true)
    const sb = client(url, conn.key.trim())
    const bucket = conn.bucket.trim()
    let folder = conn.folder.trim().replace(/^\/+/, "")
    if (folder && !folder.endsWith("/")) folder += "/"
    let ok = 0
    for (const it of itemsRef.current.filter((x) => x.result && x.upload?.state !== "done")) {
      const r = it.result!
      const path = `${folder}${r.name}`
      setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, upload: { state: "uploading" } } : x)))
      const { data, error } = await sb.storage.from(bucket).upload(path, r.file, { contentType: r.type, upsert: conn.upsert, cacheControl: "31536000" })
      const upload: UploadState = error
        ? { state: "error", message: explainUploadError(error.message, bucket) }
        : { state: "done", path: data.path, url: sb.storage.from(bucket).getPublicUrl(data.path).data.publicUrl }
      if (!error) ok++
      setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, upload } : x)))
    }
    setUploading(false)
    if (ok) toast.success(`Uploaded ${ok} cutout${ok === 1 ? "" : "s"} to “${bucket}”`)
  }

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setSettings((s) => ({ ...s, [k]: v }))
  const isId = settings.frame === "2x2" || settings.frame === "1x1" || settings.frame === "passport"
  const swatch = "size-9 shrink-0 rounded-full border transition-shadow"
  const picked = "ring-2 ring-foreground ring-offset-2 ring-offset-card"

  return (
    <div className="mx-auto max-w-6xl px-5 pt-8">
      <div className="rise mb-8">
        <p className="eyebrow" style={{ "--i": 0 } as CSSProperties}>
          Cut out
        </p>
        <h1 className="mt-2 text-4xl font-semibold sm:text-5xl" style={{ "--i": 1 } as CSSProperties}>
          Drop a photo. Keep the subject.
        </h1>
        <p className="mt-3 max-w-2xl text-muted-foreground" style={{ "--i": 2 } as CSSProperties}>
          The AI model runs in this browser tab: your photos are not sent anywhere unless you press Upload, and then only to your own Supabase project.
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {/* Drop zone */}
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              add(e.dataTransfer.files)
            }}
            className={cn(
              "hatch flex flex-col items-center justify-center gap-3 rounded-[26px] border-2 border-dashed px-6 text-center transition-colors",
              items.length ? "py-7" : "py-12",
              dragging ? "border-foreground" : "border-transparent hover:border-foreground/30",
            )}
          >
            <span className="grid size-14 place-items-center rounded-full bg-card shadow-sm">
              <Upload className="size-6" />
            </span>
            <span className="font-heading text-lg font-semibold">Drop photos here, click to choose, or paste a picture</span>
            <span className="text-sm text-muted-foreground">JPG, PNG, WebP · people, pets, products · many photos at once</span>
          </button>
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => (e.target.files && add(e.target.files), (e.target.value = ""))} />

          {/* Totals */}
          {items.length > 0 && (
            <div className="panel flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
              <div>
                <p className="text-xs font-semibold text-muted-foreground">Cutouts</p>
                <p className="font-heading text-xl font-semibold">
                  {done.length}
                  <span className="text-muted-foreground"> / {items.length}</span>
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground">Total size</p>
                <p className="font-heading text-xl font-semibold">{formatBytes(total)}</p>
              </div>
              {busy > 0 && (
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> {progress?.stage === "download" || progress?.stage === "runtime" ? "Getting the model…" : `${busy} left`}
                </span>
              )}
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="secondary" disabled={!done.length || busy > 0} onClick={() => done.forEach((x, n) => setTimeout(() => download(x.result!.file), n * 250))}>
                  <Download /> All
                </Button>
                <Button size="sm" variant="ghost" onClick={clear} aria-label="Remove all photos">
                  <Trash2 />
                </Button>
              </div>
            </div>
          )}

          {/* Photos */}
          <ul className="flex flex-col gap-2">
            {items.map((x) => {
              const r = x.result
              const canCompare = settings.frame === "original" && !!x.after
              return (
                <li key={x.id} className="soft-card p-3">
                  <div className="flex items-center gap-3">
                    <span className="checker grid size-12 shrink-0 place-items-center overflow-hidden rounded-[12px]">
                      <img src={x.after || x.before} alt="" className="size-full object-cover" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold" title={r?.name || x.original.name}>
                        {r?.name || x.original.name}
                      </p>
                      <p className={cn("truncate text-xs", x.error ? "text-bad" : "text-muted-foreground")}>
                        {x.error ? (
                          x.error
                        ) : !r ? (
                          <span className="inline-flex items-center gap-1">
                            <Loader2 className="size-3 animate-spin" /> Cutting out…
                          </span>
                        ) : (
                          <>
                            <b className="text-foreground">{formatBytes(r.after)}</b> · {r.note}
                          </>
                        )}
                      </p>
                      {x.upload && (
                        <p
                          className={cn(
                            "mt-0.5 flex items-center gap-1 truncate text-xs",
                            x.upload.state === "error" ? "text-bad" : x.upload.state === "done" ? "text-ok" : "text-muted-foreground",
                          )}
                        >
                          {x.upload.state === "uploading" && <Loader2 className="size-3 animate-spin" />}
                          {x.upload.state === "done" && <CheckCircle2 className="size-3" />}
                          {x.upload.state === "error" && <XCircle className="size-3" />}
                          {x.upload.state === "uploading" ? (
                            "Uploading…"
                          ) : x.upload.state === "done" ? (
                            <a href={x.upload.url} target="_blank" rel="noreferrer" className="truncate hover:underline">
                              Uploaded: {x.upload.path}
                            </a>
                          ) : (
                            x.upload.message
                          )}
                        </p>
                      )}
                    </div>
                    {x.error ? <Badge variant="bad">failed</Badge> : r && <Badge variant={r.found ? "ok" : "warn"}>{r.found ? "cut out" : "no subject"}</Badge>}
                    <div className="flex">
                      <Button size="icon-sm" variant="ghost" disabled={!x.after} onClick={() => toggle(x.id)} aria-label="Show the cutout" aria-expanded={!!x.open}>
                        <ChevronDown className={cn("transition-transform", x.open && "rotate-180")} />
                      </Button>
                      <Button size="icon-sm" variant="ghost" disabled={!r} onClick={() => r && download(r.file)} aria-label="Download">
                        <Download />
                      </Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => remove(x.id)} aria-label="Remove">
                        <X />
                      </Button>
                    </div>
                  </div>
                  {x.open && x.after && (
                    <div className="mt-3">
                      {canCompare ? (
                        <Compare before={x.before} after={x.after} />
                      ) : (
                        <div className="checker grid place-items-center overflow-hidden rounded-[16px] p-4">
                          <img src={x.after} alt="Cutout" className="max-h-[62vh] max-w-full rounded-[4px] object-contain shadow-[0_0_0_1px_rgba(0,0,0,.12)]" />
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>

        {/* Side panel */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <div className="soft-card flex flex-col gap-5 p-5">
            <h2 className="text-lg font-semibold">Settings</h2>

            <div className="grid gap-2">
              <Label>Background</Label>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" title="Transparent" aria-label="Transparent" aria-pressed={settings.bg === "transparent"} onClick={() => set("bg", "transparent")} className={cn(swatch, "checker", settings.bg === "transparent" && picked)} />
                {SWATCHES.map(([hex, name]) => (
                  <button
                    key={hex}
                    type="button"
                    title={name}
                    aria-label={name}
                    aria-pressed={settings.bg === "color" && settings.color === hex}
                    onClick={() => setSettings((s) => ({ ...s, bg: "color", color: hex }))}
                    className={cn(swatch, settings.bg === "color" && settings.color === hex && picked)}
                    style={{ background: hex }}
                  />
                ))}
                <label
                  title="Any colour"
                  className={cn(swatch, "relative grid cursor-pointer place-items-center", settings.bg === "color" && !SWATCHES.some(([h]) => h === settings.color) && picked)}
                  style={{ background: settings.bg === "color" && !SWATCHES.some(([h]) => h === settings.color) ? settings.color : undefined }}
                >
                  <Pipette className={cn("size-4", settings.bg === "color" && !SWATCHES.some(([h]) => h === settings.color) && "text-white [filter:drop-shadow(0_0_1.5px_rgba(0,0,0,.9))]")} />
                  <input
                    type="color"
                    aria-label="Any colour"
                    value={settings.color}
                    onChange={(e) => setSettings((s) => ({ ...s, bg: "color", color: e.target.value }))}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                  />
                </label>
                <button type="button" title="Blur the background" aria-label="Blur the background" aria-pressed={settings.bg === "blur"} onClick={() => set("bg", "blur")} className={cn(swatch, "grid place-items-center", settings.bg === "blur" && picked)}>
                  <Droplets className="size-4" />
                </button>
                <button
                  type="button"
                  title="Your own picture"
                  aria-label="Your own picture as the background"
                  aria-pressed={settings.bg === "image"}
                  onClick={() => (bgImage && settings.bg !== "image" ? set("bg", "image") : bgInput.current?.click())}
                  className={cn(swatch, "grid place-items-center", settings.bg === "image" && picked)}
                >
                  <ImageIcon className="size-4" />
                </button>
                <input ref={bgInput} type="file" accept="image/*" hidden onChange={(e) => (pickBackground(e.target.files?.[0]), (e.target.value = ""))} />
              </div>
              <p className="text-xs text-muted-foreground">
                {settings.bg === "transparent"
                  ? "See-through, to place on anything."
                  : settings.bg === "blur"
                    ? "The photo's own background, out of focus."
                    : settings.bg === "image"
                      ? "Your picture, filling the frame. Click the icon again to change it."
                      : `Solid ${settings.color}.`}
                {isId && settings.bg !== "color" && " ID photos usually need plain white or blue."}
              </p>
            </div>

            <div className="grid gap-2">
              <Label>Frame</Label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(FRAMES) as FrameKey[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={settings.frame === k}
                    onClick={() => set("frame", k)}
                    className={cn("rounded-[14px] border px-3 py-2 text-left transition-colors", settings.frame === k ? "border-foreground bg-secondary" : "hover:bg-secondary/60")}
                  >
                    <span className="block text-xs font-semibold">{FRAMES[k].label}</span>
                    <span className="block text-[11px] text-muted-foreground">{FRAME_NOTES[k]}</span>
                  </button>
                ))}
              </div>
              {settings.frame !== "original" && (
                <div className="mt-1 grid gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="padding" className="mb-0">
                      Space around the subject
                    </Label>
                    <span className="font-mono text-xs">{settings.padding}%</span>
                  </div>
                  <input id="padding" type="range" min={0} max={25} step={1} value={settings.padding} onChange={(e) => set("padding", Number(e.target.value))} className="accent-foreground" />
                </div>
              )}
            </div>

            <div className="grid gap-2">
              <Label>Model</Label>
              <div className="grid gap-1.5">
                {(Object.keys(MODELS) as ModelKey[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={settings.model === k}
                    onClick={() => set("model", k)}
                    className={cn("rounded-[14px] border px-3 py-2 text-left transition-colors", settings.model === k ? "border-foreground bg-secondary" : "hover:bg-secondary/60")}
                  >
                    <span className="flex items-baseline justify-between gap-2 text-xs font-semibold">
                      {MODELS[k].label} <span className="font-mono font-normal text-muted-foreground">{formatBytes(MODELS[k].bytes || 0)}</span>
                    </span>
                    <span className="block text-[11px] text-muted-foreground">{MODEL_NOTES[k]}</span>
                  </button>
                ))}
              </div>
              {progress?.stage === "download" && progress.total ? (
                <div className="hatch h-1.5 overflow-hidden rounded-full">
                  <div className="h-full rounded-full bg-foreground transition-[width]" style={{ width: `${Math.round(((progress.loaded || 0) / progress.total) * 100)}%` }} />
                </div>
              ) : null}
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {modelStatus(progress, !!ready[settings.model])}
              </p>
            </div>

            <div className="grid gap-2">
              <Label>Save as</Label>
              <Segmented
                label="File format"
                value={settings.format}
                onChange={(v) => set("format", v)}
                options={[
                  ["webp", "WebP"],
                  ["png", "PNG"],
                  ["jpeg", "JPEG"],
                ]}
              />
              <p className="text-xs text-muted-foreground">
                {settings.format === "webp"
                  ? "Keeps transparency at a fraction of PNG's size. Best for websites and Supabase."
                  : settings.format === "png"
                    ? "Keeps transparency, opens everywhere (Word, Canva, PowerPoint). Much bigger."
                    : "No transparency: a see-through background becomes white. Good for printing ID photos."}
              </p>
            </div>

            <Button variant="ghost" size="sm" className="self-start" onClick={() => setSettings(DEFAULT_SETTINGS)}>
              Reset to defaults
            </Button>
          </div>

          <div className="soft-card flex flex-col gap-3 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Upload to Supabase</h2>
              <CloudUpload className="size-5 text-muted-foreground" />
            </div>
            <p className="text-xs text-muted-foreground">
              Optional. Needs a bucket whose policy lets this key upload: get the SQL on{" "}
              <Link to="/setup?tab=bucket" className="font-semibold text-foreground hover:underline">
                Set up → Bucket
              </Link>
              .
            </p>
            <div className="grid gap-1.5">
              <Label htmlFor="url">Project URL</Label>
              <Input id="url" placeholder="https://abcd.supabase.co" value={conn.url} onChange={(e) => setConn({ ...conn, url: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="key">Public key (anon / publishable)</Label>
              <Input id="key" type="password" autoComplete="off" placeholder="sb_publishable_… or eyJ…" value={conn.key} onChange={(e) => setConn({ ...conn, key: e.target.value })} />
              {keyCheck && <p className={cn("text-xs", keyCheck.ok ? "text-ok" : "text-bad")}>{keyCheck.message}</p>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1.5">
                <Label htmlFor="bucket">Bucket</Label>
                <Input id="bucket" value={conn.bucket} onChange={(e) => setConn({ ...conn, bucket: e.target.value })} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="folder">Folder</Label>
                <Input id="folder" placeholder="optional/" value={conn.folder} onChange={(e) => setConn({ ...conn, folder: e.target.value })} />
              </div>
            </div>
            <label className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" className="accent-foreground" checked={conn.upsert} onChange={(e) => setConn({ ...conn, upsert: e.target.checked })} />
              Replace existing files with the same name
            </label>
            <Button disabled={!canUpload || uploading} onClick={uploadAll}>
              {uploading ? <Loader2 className="animate-spin" /> : <CloudUpload />}
              {done.length ? `Upload ${done.filter((x) => x.upload?.state !== "done").length} cutout(s)` : "Upload"}
            </Button>
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="mt-px size-3.5 shrink-0" /> Your URL and public key are saved in this browser only. Secret keys are refused.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
