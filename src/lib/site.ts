/** Set VITE_REPO_URL in .env (or your host's env settings) to your public GitHub repo. */
export const REPO_URL: string = import.meta.env.VITE_REPO_URL || "https://github.com/LynxxAsli/Supabase-Remove-Background"
export const SITE_NAME = "Cutting Clean Data"
export const AUTHOR = { name: "John Astley Acer", handle: "LynxxAsli", url: "https://github.com/LynxxAsli" }
/** The raw library file, for "copy it into your app" links. */
export const LIB_RAW_URL = `${REPO_URL.replace("github.com", "raw.githubusercontent.com")}/main/shared/cutout.js`
/** The sister projects. */
export const KEEP_AWAKE_URL = "https://supabasekeepawake.vercel.app"
export const SHRINK_URL = "https://supabase-compress-before-upload.vercel.app"
