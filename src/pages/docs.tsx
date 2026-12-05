import type { CSSProperties, ReactNode } from "react"
import { Link } from "react-router-dom"

import { REPO_URL, SHRINK_URL } from "@/lib/site"

const SECTIONS = [
  { id: "why", title: "Why do it in the browser?" },
  { id: "how", title: "How it works" },
  { id: "models", title: "Which model?" },
  { id: "photos", title: "Getting a clean cutout" },
  { id: "id", title: "ID photos" },
  { id: "formats", title: "WebP, PNG or JPEG?" },
  { id: "safety", title: "Is it safe?" },
  { id: "credits", title: "Models and licences" },
  { id: "trouble", title: "Troubleshooting" },
  { id: "contribute", title: "Self-host & contribute" },
]

function Doc({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t py-8 first:border-t-0 first:pt-0">
      <h2 className="text-2xl font-semibold">{title}</h2>
      <div className="mt-3 flex flex-col gap-3 text-muted-foreground [&_b]:text-foreground [&_:not(pre)>code]:rounded-md [&_:not(pre)>code]:bg-secondary [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.75rem] [&_:not(pre)>code]:text-foreground [&_li]:ml-5 [&_ul]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
    </section>
  )
}

const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-foreground hover:underline">
    {children}
  </a>
)

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-8">
      <div className="rise mb-10">
        <p className="eyebrow" style={{ "--i": 0 } as CSSProperties}>
          Docs
        </p>
        <h1 className="mt-2 text-4xl font-semibold sm:text-5xl" style={{ "--i": 1 } as CSSProperties}>
          Everything, briefly.
        </h1>
      </div>

      <div className="grid items-start gap-10 lg:grid-cols-[220px_1fr]">
        <nav className="hidden flex-col gap-0.5 lg:sticky lg:top-24 lg:flex" aria-label="On this page">
          {SECTIONS.map((s) => (
            <Link key={s.id} to={`#${s.id}`} className="rounded-full px-3 py-1.5 text-sm font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground">
              {s.title}
            </Link>
          ))}
        </nav>

        <article className="soft-card max-w-3xl p-6 sm:p-10">
          <Doc id="why" title="Why do it in the browser?">
            <p>
              Removing a background needs an AI model. The usual ways to get one are a website that limits free downloads or gives you a small preview, or a
              paid API that charges per photo and needs a secret key, which means you also need a server to hide that key. For a class project that's
              money, sign-ups and a backend you didn't plan for.
            </p>
            <p>
              Small open-source models are now good enough, and browsers can run them. So this project does the work <b>on the user's own device</b>: no
              cost per photo, no key to leak, no server to run, and the photo is never sent anywhere. It works the same on Supabase's free plan, on a
              static host, or in a plain HTML file.
            </p>
          </Doc>

          <Doc id="how" title="How it works">
            <ul>
              <li>
                <b>First use:</b> the page downloads the model (4 MB for Fast) from Hugging Face and{" "}
                <A href="https://onnxruntime.ai/docs/tutorials/web/">ONNX Runtime Web</A> (the program that runs it, a few megabytes) from the jsDelivr CDN. The
                browser keeps both, so the next visit starts quickly.
              </li>
              <li>
                <b>Finding the subject:</b> the photo is shrunk to the size the model was trained on (320 to 1024 pixels), and the model answers with a{" "}
                <b>mask</b>: for every pixel, how much it belongs to the subject.
              </li>
              <li>
                <b>Cutting:</b> the mask is stretched back over your photo (up to 2048 pixels on the longest side) and used as its opacity. Faint leftovers
                under 5% are wiped, and anything over 95% is made fully solid.
              </li>
              <li>
                <b>Finishing:</b> a background (none, a colour, a blur, a picture) is put behind the subject, the result is placed in the frame you chose
                and saved as WebP, PNG or JPEG.
              </li>
            </ul>
            <p>
              The first two steps are <code>segment()</code>, the last two are <code>compose()</code>. <code>removeBackground()</code> does both.
            </p>
          </Doc>

          <Doc id="models" title="Which model?">
            <ul>
              <li>
                <b>Fast</b> (U²-Net-P, 4 MB, works at 320 px): a general model that looks for the most eye-catching thing in the photo. People, pets,
                products, objects. About a second per photo. Edges around hair and fur are a little soft. Start here.
              </li>
              <li>
                <b>Quality</b> (ORMBG, 42 MB, works at 1024 px): much cleaner, sharper edges. It was trained on people, and also does well on clear single
                objects. A few seconds per photo.
              </li>
              <li>
                <b>Portrait</b> (MODNet, 25 MB, works at 512 px): made only for people, and the best of the three at keeping loose hair. Use it for ID photos
                and profile pictures. It does badly on objects.
              </li>
            </ul>
            <p>
              If one model misses, try another: they make different mistakes. On the <Link to="/cut" className="font-semibold text-foreground hover:underline">Cut out</Link>{" "}
              page, switching models cuts every photo again.
            </p>
          </Doc>

          <Doc id="photos" title="Getting a clean cutout">
            <p>No model is perfect. These help a lot:</p>
            <ul>
              <li>
                <b>One clear subject</b>, not cut in half by other things, and not tiny in the frame.
              </li>
              <li>
                <b>A background that differs from the subject.</b> A white shirt on a white wall, or a black dog on a dark sofa, is hard for any model.
              </li>
              <li>
                <b>Good, even light.</b> Strong shadows on the wall behind a person are often kept as part of the person.
              </li>
              <li>
                <b>Hard cases:</b> glass, smoke, thin straps, bicycle spokes, the gap inside a mug handle. Expect to try the Quality model, or to accept a
                small flaw.
              </li>
            </ul>
            <p>
              When the model finds nothing, the result is marked <b>no subject</b> and <code>result.found</code> is <code>false</code>, so your app can ask
              for another photo.
            </p>
          </Doc>

          <Doc id="id" title="ID photos">
            <p>
              Choose the <b>2×2 in</b>, <b>1×1 in</b> or <b>Passport 35×45 mm</b> frame and a white or blue background. The sizes are in pixels at 300 dpi
              (600×600, 300×300 and 413×531), which is what print shops and most online forms expect. The person is centred with space above the head; when
              the photo is cut off at the chest, the shoulders sit on the bottom edge.
            </p>
            <ul>
              <li>Take the photo facing the camera, in even light, against any plain wall.</li>
              <li>Use the Portrait model, and save as JPEG if the form asks for it.</li>
              <li>
                <b>Check the rules of whoever asks for the photo.</b> Schools, companies and governments each have their own (head size, background colour,
                glasses, how recent). This tool sets the size and the background; it does not check those rules, so don't rely on it for a passport or visa
                without checking the official requirements.
              </li>
              <li>ID photos are personal data. If you store them, use a <b>private</b> bucket.</li>
            </ul>
          </Doc>

          <Doc id="formats" title="WebP, PNG or JPEG?">
            <ul>
              <li>
                <b>WebP</b> (default): keeps transparency and is small. In our test, three 1200×900 cutouts were 70 to 87 KB as WebP and 639 to 826 KB as
                PNG. Every current browser shows it. Best for websites and for Supabase Storage.
              </li>
              <li>
                <b>PNG</b>: keeps transparency, lossless, opens everywhere including Word and PowerPoint. Roughly ten times bigger.
              </li>
              <li>
                <b>JPEG</b>: no transparency, so a see-through background becomes white. Small, and the safest choice for printing and for forms that ask
                for a JPG.
              </li>
            </ul>
            <p>
              Storing a lot of pictures on the free plan? The sister project <A href={SHRINK_URL}>Shrinking Big Data</A> shrinks everything else you upload
              too.
            </p>
          </Doc>

          <Doc id="safety" title="Is it safe?">
            <ul>
              <li>
                <b>Your photos stay on your device.</b> The model runs in your browser tab. Nothing is sent to us; there is no server of ours.
              </li>
              <li>
                <b>What is downloaded:</b> the model file from <code>huggingface.co</code> and the runtime from <code>cdn.jsdelivr.net</code>, at a pinned
                version. Those two sites see an ordinary download request, not your photos. You can host both files yourself (see{" "}
                <Link to="#contribute" className="font-semibold text-foreground hover:underline">
                  Self-host
                </Link>
                ).
              </li>
              <li>
                <b>Uploads go only to your project</b>, from your browser, with supabase-js, and only when you press Upload.
              </li>
              <li>
                <b>Public keys only on the website.</b> The anon / publishable key is designed to be public; what it may do is decided by your bucket's
                policies. The site refuses secret and service_role keys. Your URL and public key are saved in your browser's local storage only.
              </li>
              <li>
                <b>The CLI</b> runs on your computer and uploads only with <code>--upload</code>. Keep keys in <code>.env</code>, which is git-ignored.
              </li>
              <li>
                <b>Other people's photos:</b> cut out and publish pictures of people only with their permission.
              </li>
            </ul>
          </Doc>

          <Doc id="credits" title="Models and licences">
            <p>This project's own code is MIT. The models are made by others and are downloaded from their Hugging Face pages, not copied into this repo:</p>
            <ul>
              <li>
                <b>Fast:</b> U²-Net-P by Xuebin Qin and others (Apache-2.0), ONNX file from <A href="https://huggingface.co/BritishWerewolf/U-2-Netp">BritishWerewolf/U-2-Netp</A>.
              </li>
              <li>
                <b>Quality:</b> ORMBG, Open Remove Background Model, by schirrmacher (Apache-2.0), ONNX file from{" "}
                <A href="https://huggingface.co/onnx-community/ormbg-ONNX">onnx-community/ormbg-ONNX</A>.
              </li>
              <li>
                <b>Portrait:</b> MODNet by Zhanghan Ke and others (Apache-2.0), ONNX file from <A href="https://huggingface.co/Xenova/modnet">Xenova/modnet</A>.
              </li>
              <li>
                <b>Runtime:</b> ONNX Runtime by Microsoft (MIT).
              </li>
            </ul>
            <p>
              Apache-2.0 allows school, personal and commercial use. Some well-known background-removal models are for non-commercial use only or use a
              copyleft licence; they were left out on purpose, so you don't have to think about it.
            </p>
          </Doc>

          <Doc id="trouble" title="Troubleshooting">
            <ul>
              <li>
                <b>"Couldn't load the AI runtime" / "Couldn't download the model"</b>: the first use needs an internet connection, and a school or office
                network may block <code>cdn.jsdelivr.net</code> or <code>huggingface.co</code>. Try another network, or host the files yourself.
              </li>
              <li>
                <b>It's slow</b>: the first photo includes the download. After that, Fast takes about a second on a laptop and longer on a phone; Quality
                is several times slower. Close other heavy tabs, or use Fast.
              </li>
              <li>
                <b>"no subject"</b>: the model didn't see anything that stands out. Try another model or a clearer photo.
              </li>
              <li>
                <b>Part of the background is left, or part of the subject is missing</b>: try another model. See{" "}
                <Link to="#photos" className="font-semibold text-foreground hover:underline">
                  Getting a clean cutout
                </Link>
                .
              </li>
              <li>
                <b>The page runs out of memory with many big photos</b>: each photo is kept in memory so its look can be changed instantly. Remove the ones
                you've downloaded, or use the CLI for big batches.
              </li>
              <li>
                <b>HEIC photos from an iPhone don't open</b>: most browsers can't read HEIC. Set the camera to "Most Compatible", or share the photo as JPG.
              </li>
              <li>
                <b>"new row violates row-level security policy"</b> when uploading: the bucket's policies don't let this key upload. On Set up → Bucket
                choose who can upload and run the SQL again.
              </li>
              <li>
                <b>"Bucket not found"</b> / <b>"mime type … is not supported"</b>: run the bucket SQL, and check that the allowed types include the format
                you save as.
              </li>
            </ul>
          </Doc>

          <Doc id="contribute" title="Self-host & contribute">
            <p>
              It's a static Vite + React site: <code>npm install</code>, <code>npm run dev</code>, and deploy <code>dist/</code> anywhere (Vercel, Netlify,
              Cloudflare Pages, GitHub Pages). The library is <code>shared/cutout.js</code>; the CLI is <code>scripts/cutout.mjs</code>.
            </p>
            <p>
              To serve the model from your own site (or your own bucket) instead of Hugging Face, download the <code>.onnx</code> file and pass a model
              with your URL. The runtime can be replaced the same way: pass your own copy of <code>onnxruntime-web</code> as the <code>ort</code> option.
            </p>
            <pre className="overflow-auto rounded-[14px] bg-secondary p-3 font-mono text-xs text-foreground">{`import { MODELS, removeBackground } from "./lib/cutout.js"

const model = { ...MODELS.fast, url: "/models/u2netp.onnx" }
const result = await removeBackground(file, { model })`}</pre>
            <p>
              Ideas, bugs and pull requests are welcome on <A href={REPO_URL}>GitHub</A>.
            </p>
          </Doc>
        </article>
      </div>
    </div>
  )
}
