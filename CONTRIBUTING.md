# Contributing to Cutting Clean Data

Thanks for helping! This project exists so students and hobby builders can remove photo backgrounds without
paying for an API, so small, clear improvements are very welcome.

## Good first contributions

- Another frame (a country's visa size, a social-media banner) or another background style
- Examples for another framework (Vue, Svelte, Flutter web, React Native web)
- A manual touch-up tool for the Cut out page (paint back / erase)
- Docs fixes, clearer wording, translations
- Bug reports with steps to reproduce

## Before you start

- For anything bigger than a small fix, **open an issue first** so we can agree on the approach.
- Be kind. This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).
- Never paste a `service_role` / `sb_secret_…` key, a database password or an access token into an issue or PR.
- **Don't attach photos of other people**, or anyone's ID photo. Use pictures you made yourself or free stock photos.

## Local setup

Node 18.17+ (22 recommended).

```bash
git clone https://github.com/LynxxAsli/Supabase-Remove-Background.git
cd Supabase-Remove-Background
npm install
npm run dev          # http://localhost:5173
```

## Where things live

| Path | What it is |
| --- | --- |
| `shared/cutout.js` | **The library**: models, frames and all the rules, used by the website and the CLI and copied into people's apps. One file. |
| `shared/storage-sql.js` | Bucket SQL, used by the website and the CLI |
| `src/` | The website (Vite, React, TypeScript, shadcn/ui, Tailwind v4) |
| `scripts/cutout.mjs` | CLI: cut out folders (onnxruntime-node, sharp), upload |
| `supabase/storage-setup.sql` | Generated: `node scripts/cutout.mjs --sql > supabase/storage-setup.sql` |
| `tests/` | `node --test`: helpers, frames, SQL and a CLI run on a generated photo |

## Before opening a pull request

```bash
npm run build && npm test         # CI runs the same
```

- Keep `shared/cutout.js` **one file with no imports** except the runtime it loads by itself (people copy it as it is).
- Keep the browser library and the CLI in step: same models, same frames, same defaults, same output names.
- **Adding a model?** Its licence must allow any use, including commercial (Apache-2.0, MIT, BSD). No
  non-commercial or copyleft models. Link the model, don't copy it into the repo, and add it to the credits.
- Nothing may send a photo anywhere except the user's own Supabase project.
- If you change the SQL, keep it safe to run twice and regenerate `supabase/storage-setup.sql`.
- One topic per PR, with a short description of what and why.

## Commit messages

Short and in the imperative: `Add a 35x45 visa frame`, `Fix blur background at the frame edge`.

By contributing, you agree that your contribution is licensed under the [MIT License](LICENSE).
