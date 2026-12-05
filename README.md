<div align="center">

# Cutting Clean Data

### Remove image backgrounds for free, in the browser.

Photo in. Background out.

A small open-source AI model runs **on your own device**, so there's no API key, no sign-up, no limit and no
photo sent to anyone. Transparent cutouts, ID photos and product shots, saved as small WebP files and ready for
Supabase Storage.

**Free · open source · no sign-up · no server of ours**

[![License: MIT](https://img.shields.io/github/license/LynxxAsli/Supabase-Remove-Background?color=blue)](LICENSE)
[![CI](https://github.com/LynxxAsli/Supabase-Remove-Background/actions/workflows/ci.yml/badge.svg)](https://github.com/LynxxAsli/Supabase-Remove-Background/actions/workflows/ci.yml)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Fsupabase-remove-background.vercel.app&label=website)](https://supabase-remove-background.vercel.app)
[![GitHub stars](https://img.shields.io/github/stars/LynxxAsli/Supabase-Remove-Background?style=social)](https://github.com/LynxxAsli/Supabase-Remove-Background/stargazers)

[**🌐 Open the website**](https://supabase-remove-background.vercel.app) · [Quick start](#-quick-start) · [In your app](#-in-your-app) · [Recipes](#-recipes) · [CLI](#%EF%B8%8F-cli) · [FAQ](#-faq)

</div>

---

## 🤔 Why?

Removing a background needs an AI model. The usual ways to get one are a website that limits free downloads, or a
paid API that charges per photo and needs a secret key (so you also need a server to hide it). For a class project
that means money, sign-ups and a backend you didn't plan for.

Small open-source models are now good enough, and browsers can run them. This project does the work on the user's
device instead:

| | A paid background-removal API | Cutting Clean Data |
| --- | --- | --- |
| Cost | Per photo | Free, unlimited |
| API key / account | Yes | No |
| Needs a server | Yes, to hide the key | No: a static site or one HTML file |
| Where the photo goes | To the provider | Nowhere: it stays in the browser |
| Works on Supabase's free plan | With an Edge Function calling the API | Yes, as it is |

<img src="docs/screenshots/cut.webp" alt="The Cut out page: a photo with its background removed, next to the settings" width="100%" />

## 🧭 Six ways to use it

| | Way | Best for |
| --- | --- | --- |
| ✂️ | **Cut out page**: drop photos, pick a background and a frame, compare, download or upload to your bucket | One-off cutouts, ID photos, slides |
| 🧩 | **`cutout.js` in your app**: one file, nothing to install; `removeBackground(file)` | Any web app (React, Vue, Svelte, plain JS) |
| 🪪 | **Recipes**: 2×2 / 1×1 / passport ID photos, square product shots, profile pictures, blurred backgrounds | Getting a standard result in one line |
| ⌨️ | **CLI**: cut out whole folders on your computer and upload them | Class photos, product catalogues |
| 🤖 | **AI prompt**: paste into Claude, ChatGPT, Cursor or Copilot to wire it into your app | Letting your assistant do the edits |
| 🗄️ | **Bucket SQL**: a Supabase Storage bucket with a size limit, allowed types and upload rules | Keeping cutouts in your project |

## 🚀 Quick start

1. **Try it:** open the [website](https://supabase-remove-background.vercel.app/cut) and drop a photo.
2. **Add it to your app:** copy [`shared/cutout.js`](shared/cutout.js) into your project and call
   `removeBackground(file)` (below).
3. **Keep the results in Supabase:** on the website, **Set up → Bucket**, then paste the SQL into Supabase:
   **SQL Editor → New query → Run**. (Default version: [`supabase/storage-setup.sql`](supabase/storage-setup.sql).)

## 🧩 In your app

```bash
curl -o src/lib/cutout.js https://raw.githubusercontent.com/LynxxAsli/Supabase-Remove-Background/main/shared/cutout.js
```

```js
import { removeBackground } from "./lib/cutout.js"

const result = await removeBackground(file) // a File from <input type="file">
img.src = URL.createObjectURL(result.file)  // transparent WebP
```

That's all: nothing to install. On first use the file downloads the model (4 MB by default) from Hugging Face and
[ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/) from jsDelivr, and the browser keeps both.

Cut and upload to Supabase in one call:

```js
import { uploadCutout } from "./lib/cutout.js"

const { path, publicUrl, result } = await uploadCutout(supabase, "cutouts", "avatars/", file, { frame: "square" })

// Keep only the path in your table, never the file itself
await supabase.from("profiles").update({ avatar_path: path }).eq("id", user.id)
```

Finding the subject is the slow part. To try several looks, do it once and finish it as often as you like:

```js
import { segment, compose } from "./lib/cutout.js"

const cut = await segment(file)                             // the AI model
const onWhite = await compose(cut, { background: "#fff" })  // instant
const sticker = await compose(cut, { frame: "subject" })    // instant
```

| Option | Default | What it does |
| --- | --- | --- |
| `model` | `"fast"` | `"fast"` (4 MB), `"quality"` (42 MB), `"portrait"` (25 MB), or your own model |
| `background` | `"transparent"` | `"transparent"`, any CSS colour, `"blur"`, or a picture (File / Blob / `<img>`) |
| `frame` | `"original"` | `"subject"`, `"square"`, `"2x2"`, `"1x1"`, `"passport"` or `{ width, height }` |
| `padding` | `0.08` | Space around the subject, as a part of the frame (not used by `"original"`) |
| `format` | `"webp"` | `"webp"`, `"png"` or `"jpeg"` (no transparency: gets a white background) |
| `quality` | `0.9` | WebP / JPEG quality, 0 to 1 |
| `maxSide` | `2048` | Longest side of the working photo in pixels, never enlarged. `0` keeps the size |
| `clean` | `true` | Wipe faint leftovers of the background and make the subject fully solid |
| `onProgress` | | Called with `{ stage, loaded, total }`; stage `"download"` while the model arrives |

`result.found` is `false` when the model saw no subject, so your app can ask for another photo. Call
`preloadModel()` when your upload form opens and the first cutout is quick. TypeScript types are in
[`shared/cutout.d.ts`](shared/cutout.d.ts).

### Three models

| Model | Download (once) | Good for | Per photo |
| --- | ---: | --- | ---: |
| `fast` (U²-Net-P) | 4 MB | People, pets, products, objects. Edges a little soft | ≈ 1 s |
| `quality` (ORMBG) | 42 MB | Much cleaner edges. People first; clear single objects | ≈ 3–9 s |
| `portrait` (MODNet) | 25 MB | People only. Keeps loose hair | ≈ 1–2 s |

Times measured in Chrome on a desktop PC; phones and older laptops take longer. If your host sends the headers
`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`, the runtime may use
several CPU cores, which was about 3× faster in our test (see [`vercel.json`](vercel.json)). Without them
everything still works.

## 🪪 Recipes

```js
// ID photo: 2×2 inches (600×600 px at 300 dpi) on white. Also "1x1" and "passport" (35×45 mm).
await removeBackground(file, { model: "portrait", background: "#ffffff", frame: "2x2", format: "jpeg" })

// Product shot: square, on white, even space around the product
await removeBackground(file, { model: "quality", background: "#ffffff", frame: "square", padding: 0.1 })

// Profile picture: square and see-through, put any colour behind it with CSS
await removeBackground(file, { frame: "square", maxSide: 512 })

// Sticker for slides: cropped tight, as PNG for PowerPoint, Word or Canva
await removeBackground(file, { frame: "subject", padding: 0.02, format: "png" })

// "Portrait mode": the photo's own background, out of focus
await removeBackground(file, { background: "blur" })

// A new background picture
await removeBackground(file, { background: campusPhotoFile, frame: { width: 1280, height: 720 } })
```

<img src="docs/screenshots/id-photo.webp" alt="The Cut out page set to a 2×2 ID photo on a blue background" width="100%" />

## ⌨️ CLI

Needs Node 18.17+. [sharp](https://sharp.pixelplumbing.com) and
[onnxruntime-node](https://www.npmjs.com/package/onnxruntime-node) are installed by `npm install`. The model is
downloaded on first use and kept in `~/.cache/cutting-clean-data`.

```bash
git clone https://github.com/LynxxAsli/Supabase-Remove-Background.git
cd Supabase-Remove-Background && npm install

npm run cutout -- photos/ me.jpg                                   # transparent WebP in ./cutouts, originals untouched
npm run cutout -- class-photos/ --model portrait --bg white --frame 2x2 --format jpeg
npm run cutout -- products/ --model quality --bg white --frame square
npm run cutout -- me.jpg --bg blur
npm run cutout -- photos/ --upload --bucket cutouts --prefix team/ # then upload to Supabase
npm run cutout -- --download all                                   # get the models now, work offline later
npm run cutout -- --help
```

Supabase settings for `--upload` go in `.env` (see [`.env.example`](.env.example)): `SUPABASE_URL` and
`SUPABASE_KEY`. The public key is enough when the bucket policy allows uploads.

## ❓ FAQ

**How good is it?** Good on clear photos: one subject, decent light, a background that differs from it. It
struggles with glass, smoke, thin straps and subjects the same colour as the wall. If one model misses, try
another; they make different mistakes. Paid services use far bigger models and are still better on hard photos.

**Is it really free?** Yes. The model runs on the user's device, so there's nothing to bill. The models are
open source under Apache-2.0, which allows school, personal and commercial use.

**Why WebP and not PNG?** In our test, three 1200×900 cutouts were 639 to 826 KB as PNG and 70 to 87 KB as
transparent WebP. On Supabase's free 1 GB that's about 1,500 cutouts versus about 13,000. Choose PNG when you
need to paste into Word or PowerPoint.

**Can I use it for passport photos?** It sets the size and the background colour. It doesn't check official
rules (head size, expression, glasses), so check the requirements of whoever asks for the photo.

**Is it safe?** Photos are processed in the browser and are never sent to us; there is no server of ours. The
model and runtime are downloaded from Hugging Face and jsDelivr at pinned versions. The website refuses secret
keys. See [SECURITY.md](SECURITY.md) and the [docs](https://supabase-remove-background.vercel.app/docs#safety).

**Does it work offline?** After the first use the browser has the model and the runtime cached. The CLI works
offline once the models are downloaded.

## 🙏 Credits

The models are made by others and downloaded from their Hugging Face pages; they are not copied into this repo.

- **Fast:** U²-Net-P by Xuebin Qin et al., Apache-2.0 ([ONNX file](https://huggingface.co/BritishWerewolf/U-2-Netp))
- **Quality:** ORMBG (Open Remove Background Model) by schirrmacher, Apache-2.0 ([ONNX file](https://huggingface.co/onnx-community/ormbg-ONNX))
- **Portrait:** MODNet by Zhanghan Ke et al., Apache-2.0 ([ONNX file](https://huggingface.co/Xenova/modnet))
- **Runtime:** [ONNX Runtime](https://onnxruntime.ai) by Microsoft, MIT

The photos in the screenshots are from [Unsplash](https://unsplash.com/license) via Lorem Picsum.

## 🛠️ Self-host & contribute

A static Vite + React site: `npm install`, `npm run dev`, deploy `dist/` anywhere. Set `VITE_REPO_URL` to your fork.
`npm test` runs the tests. See [CONTRIBUTING.md](CONTRIBUTING.md).

Also by the same author: **[Shrinking Big Data](https://github.com/LynxxAsli/Supabase-Compress-Before-Upload)**
makes Supabase's free 1 GB of storage last, and **[Sending Little Data](https://github.com/LynxxAsli/Supabase-Keep-Awake)**
keeps free Supabase projects from pausing.

## 📄 License

[MIT](LICENSE) © John Astley Acer. Not affiliated with Supabase. The AI models have their own licences (above).
