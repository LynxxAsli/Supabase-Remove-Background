# Security Policy

## Supported versions

Only the latest release and the `main` branch get fixes.

## Reporting a vulnerability

**Please don't open a public issue.** Use GitHub's private reporting instead:

1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability**.
3. Describe the problem and how to reproduce it.

Only the maintainer can see the report. You can expect a first reply within a week. Once it's fixed, you'll be
credited in the release notes if you'd like.

**Never include real secrets** (`service_role` / `sb_secret_…` keys, database passwords, access tokens) or
photos of real people in a report. Use placeholders and pictures you made yourself.

## What's in scope

- The website: anything that sends photos or keys anywhere other than the user's own Supabase project, or that
  accepts secret keys
- `shared/cutout.js`: anything that lets a crafted picture run code or leak data, or that loads code from
  somewhere other than the pinned runtime
- The bucket SQL (`shared/storage-sql.js`): policies that grant more than the option the user picked describes
- The CLI: anything that leaks keys, writes outside `--out` or the model cache, or uploads without `--upload`

## Design notes

- Background removal runs entirely in the browser (ONNX Runtime Web on WebAssembly). The site has no backend.
- Two things are downloaded at run time: the model file from `huggingface.co` and ONNX Runtime Web from
  `cdn.jsdelivr.net`, at a version pinned in `shared/cutout.js` (`ORT_VERSION`). Those requests don't contain
  the user's photos. Both can be replaced with self-hosted copies through the `model` and `ort` options.
- The website refuses `sb_secret_…` and `service_role` keys. The URL and public key are kept in `localStorage`.
- The "Anyone (demo)" policy lets anyone with the public key upload to that one bucket. The UI and docs say so.
- ID photos are personal data: the docs recommend a private bucket for them.
