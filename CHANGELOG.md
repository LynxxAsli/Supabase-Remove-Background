# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-05

First public release.

### Added

- `shared/cutout.js`: a one-file browser library with nothing to install. `removeBackground()` finds the subject
  with an open-source model running in the browser (ONNX Runtime Web) and returns a finished picture;
  `segment()` + `compose()` split that into the slow and the instant part; `uploadCutout()` cuts and uploads with
  supabase-js; `preloadModel()` gets a model ready early.
- Three models, all Apache-2.0: Fast (U²-Net-P, 4 MB), Quality (ORMBG, 42 MB) and Portrait (MODNet, 25 MB)
- Backgrounds: transparent, any colour, blur, or your own picture. Frames: original, crop to subject, square,
  2×2 in, 1×1 in and passport (35×45 mm) ID photos, or any pixel size. Output as WebP, PNG or JPEG.
- Website: Cut out page (drag and drop, paste, before/after compare, download, upload to your bucket), Set up
  (app code, recipes, bucket SQL generator, CLI, AI prompt) and Docs, with light and dark themes
- CLI (`scripts/cutout.mjs`): cut out whole folders with onnxruntime-node and sharp, with the same options, and
  upload the results to a bucket
- Bucket SQL with a file size limit, allowed types and upload policies (signed-in, own folder, or anyone for demos)
- Tests and CI

[Unreleased]: https://github.com/LynxxAsli/Supabase-Remove-Background/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/LynxxAsli/Supabase-Remove-Background/releases/tag/v1.0.0
