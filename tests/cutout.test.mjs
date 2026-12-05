import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readdirSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"

import {
  MODELS,
  cutoutName,
  effectiveBackground,
  fitSize,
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
import { bucketSql, checkBucketName, sizeToBytes } from "../shared/storage-sql.js"

test("names and sizes", () => {
  assert.equal(cutoutName("dir/Holiday.PNG", "webp"), "dir/Holiday-cutout.webp")
  assert.equal(cutoutName("", "png"), "photo-cutout.png")
  assert.equal(formatBytes(1536), "1.50 KB")
  assert.deepEqual(fitSize(4000, 3000, 2048), { width: 2048, height: 1536 })
  assert.deepEqual(fitSize(800, 600, 2048), { width: 800, height: 600 }, "never upscales")
})

test("models and frames are looked up by name", () => {
  for (const key of Object.keys(MODELS)) {
    const m = resolveModel(key)
    assert.match(m.url, /^https:\/\/huggingface\.co\//)
    assert.equal(m.license, "Apache-2.0", "only models anyone may use for anything")
  }
  assert.throws(() => resolveModel("nope"), /Unknown model/)
  assert.equal(resolveFrame("2X2").width, 600)
  assert.deepEqual(resolveFrame({ width: 10, height: 20 }), { width: 10, height: 20 })
  assert.throws(() => resolveFrame("poster"), /Unknown frame/)
})

test("the model sees the size it was trained on", () => {
  assert.deepEqual(inputSize(MODELS.fast, 4000, 3000), { width: 320, height: 320 })
  assert.deepEqual(inputSize(MODELS.quality, 800, 1200), { width: 1024, height: 1024 })
  assert.deepEqual(inputSize(MODELS.portrait, 1200, 900), { width: 672, height: 512 }, "keeps the shape, multiples of 32")
  const pano = inputSize(MODELS.portrait, 5000, 500)
  assert.ok(pano.width <= 1024 && pano.width % 32 === 0 && pano.height >= 32, "very wide photos stay small")
})

test("pixels become planar, normalised numbers", () => {
  const model = { mean: [0.5, 0.5, 0.5], std: [0.5, 0.5, 0.5] }
  const rgba = new Uint8Array([255, 0, 127.5, 255, 0, 255, 255, 255])
  const t = toTensorData(rgba, 2, 1, model)
  assert.deepEqual(Array.from(t).map((v) => Math.round(v * 100) / 100), [1, -1, -1, 1, -0, 1])
  const rgb = toTensorData(new Uint8Array([255, 0, 0]), 1, 1, { mean: [0, 0, 0], std: [1, 1, 1] }, 3)
  assert.deepEqual(Array.from(rgb), [1, 0, 0])
})

test("the mask is tidied", () => {
  assert.deepEqual(Array.from(toAlpha([0, 0.03, 0.5, 0.97, 1], 5)), [0, 0, 128, 255, 255], "faint leftovers go, the subject is solid")
  assert.deepEqual(Array.from(toAlpha([0, 0.5, 1], 3, { clean: false })), [0, 128, 255])
  assert.deepEqual(Array.from(toAlpha([2, 4, 6], 3, { stretch: true, clean: false })), [0, 128, 255], "stretch uses the full range")
  assert.deepEqual(Array.from(toAlpha([-3, 7], 2)), [0, 255], "out-of-range answers are clipped")
})

test("the subject is found", () => {
  const w = 10
  const h = 10
  const alpha = new Uint8Array(w * h)
  for (let y = 4; y < 10; y++) for (let x = 2; x < 6; x++) alpha[y * w + x] = 255
  assert.deepEqual(subjectBox(alpha, w, h), { x: 0.2, y: 0.4, width: 0.4, height: 0.6, coverage: 0.24 })
  assert.equal(subjectBox(new Uint8Array(w * h), w, h), null, "an empty mask has no subject")
})

test("frames place the subject", () => {
  const box = { x: 0.25, y: 0.25, width: 0.5, height: 0.5, coverage: 0.25 }
  assert.deepEqual(planOutput(1000, 800, box, { frame: "original" }), { width: 1000, height: 800, scale: 1, dx: 0, dy: 0 })

  // Crop to subject: the subject (500×400) plus 10% space on every side, at the photo's own scale.
  const crop = planOutput(1000, 800, box, { frame: "subject", padding: 0.1, maxSide: 0 })
  assert.deepEqual({ width: crop.width, height: crop.height, scale: Math.round(crop.scale * 1000) / 1000 }, { width: 625, height: 500, scale: 1 })
  assert.equal(crop.dx + 250, 62.5, "the subject's left edge lands on the padding (10% of 625)")

  // A fixed size: centred, with padding.
  const id = planOutput(1000, 800, box, { frame: "2x2", padding: 0.1 })
  assert.equal(id.width, 600)
  assert.equal(id.height, 600)
  const left = id.dx + 250 * id.scale
  const right = id.dx + 750 * id.scale
  assert.ok(Math.abs(left - 60) < 0.01 && Math.abs(right - 540) < 0.01, "fills the width between the paddings")
  const top = id.dy + 200 * id.scale
  const bottom = id.dy + 600 * id.scale
  assert.ok(Math.abs(top - (600 - bottom)) < 0.01, "and is centred top to bottom")

  // Head and shoulders, cut off by the bottom of the photo: stands on the bottom edge.
  const portrait = { x: 0.3, y: 0.2, width: 0.4, height: 0.8, coverage: 0.3 }
  const p = planOutput(1000, 1000, portrait, { frame: "passport", padding: 0.1 })
  assert.ok(Math.abs(p.dy + 1000 * p.scale - 531) < 0.01, "no gap under the shoulders")
  assert.ok(p.dy + 200 * p.scale >= 53, "space above the head")

  // Nothing found: the whole photo, untouched or fitted into the asked size.
  assert.deepEqual(planOutput(1000, 800, null, { frame: "square" }), { width: 1000, height: 800, scale: 1, dx: 0, dy: 0 })
  assert.equal(planOutput(1000, 800, null, { frame: "1x1" }).width, 300)

  // Sizes without pixels are capped.
  assert.ok(planOutput(4000, 3000, { x: 0, y: 0.1, width: 1, height: 0.8, coverage: 0.8 }, { frame: "square", maxSide: 1024 }).width <= 1024)
})

test("the visible part of a plan, in whole pixels", () => {
  assert.deepEqual(visibleRect({ width: 100, height: 100, scale: 1, dx: 0, dy: 0 }, 100, 100), {
    source: { x: 0, y: 0, width: 100, height: 100 },
    dest: { x: 0, y: 0, width: 100, height: 100 },
  })
  // The photo is twice the frame and shifted left: only its middle shows.
  assert.deepEqual(visibleRect({ width: 100, height: 100, scale: 0.5, dx: -50, dy: 0 }, 400, 200), {
    source: { x: 100, y: 0, width: 200, height: 200 },
    dest: { x: 0, y: 0, width: 100, height: 100 },
  })
  // The photo is smaller than the frame: it sits inside.
  assert.deepEqual(visibleRect({ width: 300, height: 300, scale: 1, dx: 100, dy: 50 }, 100, 100).dest, { x: 100, y: 50, width: 100, height: 100 })
  assert.equal(visibleRect({ width: 100, height: 100, scale: 1, dx: 500, dy: 0 }, 100, 100), null)
})

test("JPEG gets a white background instead of transparency", () => {
  assert.equal(effectiveBackground("transparent", "jpeg"), "#ffffff")
  assert.equal(effectiveBackground(undefined, "jpeg"), "#ffffff")
  assert.equal(effectiveBackground(undefined, "webp"), "transparent")
  assert.equal(effectiveBackground("royalblue", "jpeg"), "royalblue")
  assert.equal(effectiveBackground("blur", "webp"), "blur")
})

test("bucket SQL", () => {
  const sql = bucketSql({ bucket: "id-photos", isPublic: false, maxSize: "500KB", mimeTypes: "image/webp", who: "own-folder" })
  assert.match(sql, /values \('id-photos', 'id-photos', false, 512000, array\['image\/webp'\]\)/)
  assert.match(sql, /create policy "ccd id-photos: upload" on storage\.objects/)
  assert.match(sql, /storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)::text\)/)
  assert.doesNotMatch(sql, /anon/)
  assert.match(bucketSql({ who: "anyone" }), /to anon, authenticated/)
  assert.match(bucketSql({ maxSize: "", mimeTypes: "" }), /true, null, null\)/)
  assert.throws(() => bucketSql({ bucket: "Bad Name" }))
  assert.equal(checkBucketName("x'; drop"), "Use lowercase letters, numbers, dots, dashes or underscores (max 63).")
  assert.equal(sizeToBytes("2MB"), 2097152)
})

const cli = (...args) => spawnSync(process.execPath, ["scripts/cutout.mjs", ...args], { encoding: "utf8" })
const has = async (name) => import(name).then(() => true, () => false)

test("CLI explains itself and refuses nonsense", () => {
  assert.match(cli("--help").stdout, /remove photo backgrounds/)
  assert.match(cli("--sql", "--bucket", "avatars").stdout, /storage bucket "avatars"/)
  const none = cli(path.join(tmpdir(), "ccd-no-such-folder"))
  assert.equal(none.status, 1)
  assert.match(none.stderr, /No files found/)
})

test("CLI cuts out a folder of photos", { skip: !((await has("sharp")) && (await has("onnxruntime-node"))) && "sharp / onnxruntime-node not installed" }, async (t) => {
  // The model comes from the internet the first time. No connection: nothing to test here.
  if (cli("--download", "fast").status !== 0) return t.skip("couldn't download the model (offline?)")

  const sharp = (await import("sharp")).default
  const dir = mkdtempSync(path.join(tmpdir(), "ccd-test-"))
  const src = path.join(dir, "in")
  const out = path.join(dir, "out")
  mkdirSync(src)
  // A "product photo": a dark red ball on a pale, slightly noisy table.
  const w = 640
  const h = 480
  const raw = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inside = (x - 320) ** 2 + (y - 240) ** 2 < 120 ** 2
      const n = Math.random() * 12
      raw.set(inside ? [150 + n, 20 + n, 30 + n] : [225 + n, 222 + n, 215 + n], (y * w + x) * 3)
    }
  await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).jpeg().toFile(path.join(src, "ball.jpg"))
  await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png().toFile(path.join(src, "ball2.png"))

  // Transparent WebP, same size as the photo.
  const a = cli(src, "--out", out)
  assert.equal(a.status, 0, a.stderr + a.stdout)
  assert.deepEqual(readdirSync(out).sort(), ["ball-cutout.webp", "ball2-cutout.webp"])
  const cut = await sharp(path.join(out, "ball-cutout.webp")).raw().toBuffer({ resolveWithObject: true })
  assert.deepEqual([cut.info.width, cut.info.height, cut.info.channels], [w, h, 4])
  const alphaAt = (x, y) => cut.data[(y * w + x) * 4 + 3]
  assert.ok(alphaAt(320, 240) > 240, "the ball is kept")
  assert.ok(alphaAt(8, 8) < 16 && alphaAt(630, 470) < 16, "the table is gone")

  // An ID-style picture: fixed size, solid colour, JPEG.
  const b = cli(path.join(src, "ball.jpg"), "--out", out, "--frame", "1x1", "--bg", "#1d4ed8", "--format", "jpeg")
  assert.equal(b.status, 0, b.stderr + b.stdout)
  const id = await sharp(path.join(out, "ball-cutout.jpg")).raw().toBuffer({ resolveWithObject: true })
  assert.deepEqual([id.info.width, id.info.height, id.info.channels], [300, 300, 3])
  const corner = Array.from(id.data.subarray(0, 3))
  assert.ok(corner[2] > 180 && corner[0] < 80, `the corner is blue, got ${corner}`)
  const centre = Array.from(id.data.subarray((150 * 300 + 150) * 3, (150 * 300 + 150) * 3 + 3))
  assert.ok(centre[0] > 110 && centre[2] < 90, `the ball is in the middle, got ${centre}`)
})
