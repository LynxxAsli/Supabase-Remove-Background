import { useMemo, useState, type CSSProperties, type ReactNode } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Bot, Code2, Database, IdCard, Terminal } from "lucide-react"

import { CodeBlock, CommandLine } from "@/components/code-block"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { LIB_RAW_URL, REPO_URL } from "@/lib/site"
import { cn } from "@/lib/utils"
import { DEFAULT_BUCKET, bucketSql, checkBucketName } from "@shared/storage-sql.js"

const TABS = [
  { id: "app", label: "In your app", icon: Code2 },
  { id: "recipes", label: "Recipes", icon: IdCard },
  { id: "bucket", label: "Bucket", icon: Database },
  { id: "cli", label: "CLI", icon: Terminal },
  { id: "prompt", label: "AI prompt", icon: Bot },
]

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="grid gap-3 border-t pt-6 first:border-t-0 first:pt-0 sm:grid-cols-[48px_1fr]">
      <span className="font-heading text-3xl font-semibold text-foreground/15">0{n}</span>
      <div className="flex min-w-0 flex-col gap-3">
        <h3 className="text-lg font-semibold">{title}</h3>
        <div className="flex flex-col gap-3 text-sm text-muted-foreground [&_b]:text-foreground [&_code]:rounded-md [&_code]:bg-secondary [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.75rem] [&_code]:text-foreground">
          {children}
        </div>
      </div>
    </div>
  )
}

function Choice<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string, string][] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {options.map(([v, title, text]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={cn("rounded-[16px] border p-3 text-left transition-colors", value === v ? "border-foreground bg-card" : "hover:bg-card/60")}
        >
          <span className="block text-sm font-semibold">{title}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{text}</span>
        </button>
      ))}
    </div>
  )
}

const REACT_EXAMPLE = `import { createClient } from "@supabase/supabase-js"
import { preloadModel, uploadCutout } from "./lib/cutout.js"

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

export function AvatarPicker() {
  async function onChange(e) {
    const file = e.target.files[0]
    if (!file) return
    // Background removed in the browser, saved as a small square WebP, then uploaded
    const { path, publicUrl, result } = await uploadCutout(supabase, "cutouts", "avatars/", file, {
      frame: "square",
      background: "#e5e7eb",
    })
    if (!result.found) alert("We couldn't find a person in that photo. Try another one.")
    // Keep only the path (or URL) in your table. Never the file itself.
    await supabase.from("profiles").update({ avatar_path: path }).eq("id", userId)
  }
  // Start downloading the model when the picker appears, so the first cutout is quick
  return <input type="file" accept="image/*" onChange={onChange} onFocus={() => preloadModel()} />
}`

const MANUAL_EXAMPLE = `import { removeBackground } from "./lib/cutout.js"

const result = await removeBackground(file, {
  model: "fast",             // "fast" (4 MB) | "quality" (42 MB) | "portrait" (25 MB)
  background: "transparent", // or "#ffffff", "royalblue", "blur", or a picture (File / Blob / <img>)
  frame: "original",         // "subject" | "square" | "2x2" | "1x1" | "passport" | { width, height }
  format: "webp",            // "webp" | "png" | "jpeg"
  onProgress: (p) => console.log(p.stage, p.loaded, p.total), // "download" while the model arrives
})

result.file    // the finished File, ready to show, download or upload
result.found   // false when the model saw no subject
result.note    // "1200×900 WEBP, transparent"

img.src = URL.createObjectURL(result.file)`

const TWO_STEP_EXAMPLE = `import { segment, compose } from "./lib/cutout.js"

const cut = await segment(file)                                    // the AI model: 1 to 9 seconds

const sticker = await compose(cut, { frame: "subject" })           // each of these is instant
const onWhite = await compose(cut, { background: "#ffffff" })
const idPhoto = await compose(cut, { background: "#1d4ed8", frame: "2x2", format: "jpeg" })`

const HTML_EXAMPLE = `<input type="file" id="pick" accept="image/*" />
<img id="out" />

<script type="module">
  import { removeBackground } from "./cutout.js"

  document.querySelector("#pick").onchange = async (e) => {
    const result = await removeBackground(e.target.files[0])
    document.querySelector("#out").src = URL.createObjectURL(result.file)
  }
</script>`

const HEADERS_EXAMPLE = `Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp`

function AppTab() {
  return (
    <div className="flex flex-col gap-8">
      <Step n={1} title="Copy one file into your project">
        <p>
          <code>cutout.js</code> works with React, Vue, Svelte, Next.js (client side) or plain HTML. There's nothing to install and no API key: on first use it
          downloads the AI model (4 MB by default) and the runtime that runs it, and the browser keeps both. TypeScript types are in <code>cutout.d.ts</code>{" "}
          next to it.
        </p>
        <CommandLine command={`curl -o src/lib/cutout.js ${LIB_RAW_URL}`} />
        <p>
          Or open{" "}
          <a href={`${REPO_URL}/blob/main/shared/cutout.js`} target="_blank" rel="noreferrer" className="font-semibold text-foreground hover:underline">
            shared/cutout.js on GitHub
          </a>{" "}
          and copy it.
        </p>
      </Step>
      <Step n={2} title="Remove the background">
        <CodeBlock code={MANUAL_EXAMPLE} title="removeBackground" />
      </Step>
      <Step n={3} title="Or cut and upload to Supabase in one call">
        <CodeBlock code={REACT_EXAMPLE} filename="AvatarPicker.jsx" />
      </Step>
      <Step n={4} title="Several looks from one photo">
        <p>
          Finding the subject is the slow part. Do it once with <code>segment()</code>, then call <code>compose()</code> as often as you like: this is how
          the Cut out page changes colours and frames instantly.
        </p>
        <CodeBlock code={TWO_STEP_EXAMPLE} title="segment + compose" />
      </Step>
      <Step n={5} title="No framework? Plain HTML works">
        <p>
          Serve the folder with any local server (for example <code>npx serve</code>); browsers don't load modules from <code>file://</code>.
        </p>
        <CodeBlock code={HTML_EXAMPLE} filename="index.html" />
      </Step>
      <Step n={6} title="Optional: about 3× faster">
        <p>
          If your host sends these two headers, the runtime may use several CPU cores. Without them everything still works, on one core. On Vercel put them
          in <code>vercel.json</code>, on Netlify and Cloudflare Pages in <code>public/_headers</code>; this repo has both as examples. One side effect: an <code>&lt;img&gt;</code> that shows a
          picture from another site then needs the <code>crossorigin="anonymous"</code> attribute.
        </p>
        <CodeBlock code={HEADERS_EXAMPLE} title="Response headers" />
      </Step>
    </div>
  )
}

const RECIPES: { title: string; text: string; link: string; code: string }[] = [
  {
    title: "ID photo, 2×2 inches on white",
    text: "600×600 pixels is 2×2 inches at 300 dpi. The person is centred, with head room, standing on the bottom edge. Use the 1×1 or passport (35×45 mm) frame the same way.",
    link: "/cut?frame=2x2&bg=white&model=portrait",
    code: `await removeBackground(file, { model: "portrait", background: "#ffffff", frame: "2x2", format: "jpeg" })`,
  },
  {
    title: "Product shot, square on white",
    text: "For a school e-commerce project or an online shop: the product cropped square with even space around it.",
    link: "/cut?frame=square&bg=white&model=quality",
    code: `await removeBackground(file, { model: "quality", background: "#ffffff", frame: "square", padding: 0.1 })`,
  },
  {
    title: "Profile picture",
    text: "A square, see-through cutout: put any colour behind it with CSS and change it whenever you like.",
    link: "/cut?frame=square&bg=transparent",
    code: `await removeBackground(file, { frame: "square", maxSide: 512 })`,
  },
  {
    title: "Sticker or slide cutout",
    text: "Cropped tight around the subject, as PNG so it drops straight into PowerPoint, Word or Canva.",
    link: "/cut?frame=subject&bg=transparent",
    code: `await removeBackground(file, { frame: "subject", padding: 0.02, format: "png" })`,
  },
  {
    title: "Blurred background",
    text: "The “portrait mode” look: the subject stays sharp and the photo's own background goes out of focus.",
    link: "/cut?frame=original&bg=blur",
    code: `await removeBackground(file, { background: "blur" })`,
  },
  {
    title: "A new background",
    text: "Put the subject in front of any picture: a campus photo, a banner, a gradient you made.",
    link: "/cut",
    code: `await removeBackground(file, { background: campusPhotoFile, frame: { width: 1280, height: 720 } })`,
  },
]

function RecipesTab() {
  return (
    <div className="flex flex-col gap-8">
      {RECIPES.map((r, n) => (
        <Step key={r.title} n={n + 1} title={r.title}>
          <p>{r.text}</p>
          <CodeBlock code={r.code} title="cutout.js" />
          <p>
            <Link to={r.link} className="font-semibold text-foreground hover:underline">
              Try it on the Cut out page →
            </Link>
          </p>
        </Step>
      ))}
    </div>
  )
}

function BucketTab() {
  const [bucket, setBucket] = useState(DEFAULT_BUCKET.bucket)
  const [isPublic, setPublic] = useState<"public" | "private">("public")
  const [maxSize, setMaxSize] = useState(DEFAULT_BUCKET.maxSize)
  const [mimeTypes, setMimeTypes] = useState(DEFAULT_BUCKET.mimeTypes)
  const [who, setWho] = useState<"authenticated" | "own-folder" | "anyone">("authenticated")

  const nameError = checkBucketName(bucket)
  const sql = useMemo(() => {
    try {
      return bucketSql({ bucket, isPublic: isPublic === "public", maxSize, mimeTypes, who })
    } catch (e) {
      return `-- ${(e as Error).message}`
    }
  }, [bucket, isPublic, maxSize, mimeTypes, who])

  return (
    <div className="flex flex-col gap-8">
      <Step n={1} title="Describe your bucket">
        <p>
          You only need this if you want to keep cutouts in Supabase Storage. A WebP cutout is usually 50 to 400 KB, so a 2 MB limit is generous and still
          stops someone filling your free 1 GB with huge files.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="b-name">Bucket name</Label>
            <Input id="b-name" value={bucket} onChange={(e) => setBucket(e.target.value.toLowerCase())} aria-invalid={!!nameError} />
            {nameError && <p className="text-xs text-bad">{nameError}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="b-size">Max file size</Label>
            <Input id="b-size" value={maxSize} placeholder="e.g. 500KB, 2MB (empty = no limit)" onChange={(e) => setMaxSize(e.target.value)} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="b-types">Allowed types</Label>
            <Input id="b-types" value={mimeTypes} placeholder="empty = any type" onChange={(e) => setMimeTypes(e.target.value)} />
            <p className="text-xs">
              Remove <code>image/png</code> to accept only the small formats.
            </p>
          </div>
        </div>
        <Label>Who can see the files?</Label>
        <Choice
          value={isPublic}
          onChange={setPublic}
          options={[
            ["public", "Public", "Plain URLs. Avatars, product photos, stickers."],
            ["private", "Private", "Signed URLs only. Use this for ID photos."],
          ]}
        />
        <Label>Who can upload?</Label>
        <Choice
          value={who}
          onChange={setWho}
          options={[
            ["authenticated", "Signed-in users", "Any logged-in user of your app."],
            ["own-folder", "Own folder only", "Users only touch files under <their id>/."],
            ["anyone", "Anyone (demo)", "Anyone with your public key. For demos and this site's Upload button."],
          ]}
        />
      </Step>
      <Step n={2} title="Run it in Supabase">
        <p>
          Dashboard → <b>SQL Editor</b> → <b>New query</b> → paste → <b>Run</b>. It's safe to run again whenever you change something above.
        </p>
        <CodeBlock code={sql} filename="supabase/storage-setup.sql" />
      </Step>
    </div>
  )
}

function CliTab() {
  return (
    <div className="flex flex-col gap-8">
      <Step n={1} title="Get the CLI">
        <p>
          Needs Node 18.17 or newer. <b>sharp</b> and <b>onnxruntime-node</b> are installed for you. The model is downloaded on first use and kept in{" "}
          <code>~/.cache/cutting-clean-data</code>; your photos stay on your computer.
        </p>
        <CommandLine command={`git clone ${REPO_URL}.git && cd ${REPO_URL.split("/").pop()} && npm install`} />
      </Step>
      <Step n={2} title="Cut out a folder">
        <p>
          Your originals are never touched; cutouts go to <code>./cutouts</code> as transparent WebP.
        </p>
        <CommandLine command="npm run cutout -- photos/ me.jpg" />
      </Step>
      <Step n={3} title="ID photos and product shots">
        <CommandLine command="npm run cutout -- class-photos/ --model portrait --bg white --frame 2x2 --format jpeg" />
        <CommandLine command="npm run cutout -- products/ --model quality --bg white --frame square" />
        <CommandLine command="npm run cutout -- me.jpg --bg blur" />
        <p>
          <code>--bg</code> takes <code>transparent</code>, a colour, <code>blur</code> or a picture file. <code>--frame</code> takes <code>original</code>,{" "}
          <code>subject</code>, <code>square</code>, <code>2x2</code>, <code>1x1</code>, <code>passport</code> or a size like <code>800x600</code>.
        </p>
      </Step>
      <Step n={4} title="Cut out and upload">
        <p>
          Put <code>SUPABASE_URL</code> and <code>SUPABASE_KEY</code> in a <code>.env</code> file (see <code>.env.example</code>). The public key works when
          the bucket's policy allows it.
        </p>
        <CommandLine command="npm run cutout -- photos/ --upload --bucket cutouts --prefix team/" />
      </Step>
      <Step n={5} title="Going offline?">
        <p>Get all three models while you still have a connection:</p>
        <CommandLine command="npm run cutout -- --download all" />
      </Step>
    </div>
  )
}

const PROMPT = `I want my web app to remove the background of photos in the browser, for free, without any paid API.

Use the open-source library from ${REPO_URL} :
1. Download ${LIB_RAW_URL} into my project next to my other helpers (e.g. src/lib/cutout.js).
   It is one file with nothing to install. It loads ONNX Runtime Web and a small open-source model at run time.
2. Find the place where users pick a photo (profile picture, product photo, ID photo) and run
   removeBackground(file, options) on it before showing or uploading it. Useful options:
   - model: "fast" (default, 4 MB), "quality" (42 MB, cleaner edges) or "portrait" (25 MB, people only)
   - background: "transparent", a CSS colour, "blur", or an image
   - frame: "original", "subject", "square", "2x2", "1x1", "passport" or { width, height }
   - format: "webp" (default), "png" or "jpeg"
3. Show progress while it works: pass onProgress (stage "download" has loaded/total bytes) and call
   preloadModel() when the upload form opens. If result.found is false, ask the user for a clearer photo.
4. If I use Supabase, upload with uploadCutout(supabase, bucket, "folder/", file, options) and store only the returned
   path in my table. Give me the SQL for a bucket with a file_size_limit and allowed_mime_types
   (image/webp, image/png, image/jpeg); make it private if it holds ID photos. Show me the SQL, don't run it.
5. This must run in the browser only ("use client" in Next.js). Never send the photo to a server or a third-party API.
Never use or ask for my service_role / secret key in frontend code.`

function PromptTab() {
  return (
    <div className="flex flex-col gap-8">
      <Step n={1} title="Paste this into Claude, ChatGPT, Cursor or Copilot">
        <p>Open your project in the assistant first, so it can find your upload form.</p>
        <CodeBlock code={PROMPT} title="Prompt" />
      </Step>
    </div>
  )
}

export default function SetupPage() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.id === params.get("tab")) ? params.get("tab")! : "app"

  return (
    <div className="mx-auto max-w-6xl px-5 pt-8">
      <div className="rise mb-8">
        <p className="eyebrow" style={{ "--i": 0 } as CSSProperties}>
          Set up
        </p>
        <h1 className="mt-2 text-4xl font-semibold sm:text-5xl" style={{ "--i": 1 } as CSSProperties}>
          Background removal, built into your project.
        </h1>
        <p className="mt-3 max-w-2xl text-muted-foreground" style={{ "--i": 2 } as CSSProperties}>
          One file in your app, recipes for ID photos and product shots, a bucket to keep the results, and a CLI for whole folders.
        </p>
      </div>
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              <t.icon /> {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="soft-card mt-2 p-6 sm:p-8">
          <TabsContent value="app">
            <AppTab />
          </TabsContent>
          <TabsContent value="recipes">
            <RecipesTab />
          </TabsContent>
          <TabsContent value="bucket">
            <BucketTab />
          </TabsContent>
          <TabsContent value="cli">
            <CliTab />
          </TabsContent>
          <TabsContent value="prompt">
            <PromptTab />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}
