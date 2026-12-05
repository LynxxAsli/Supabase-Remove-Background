import { useCallback, useEffect, useState } from "react"

type Mode = "light" | "dark"
const KEY = "ccd:theme"

function initial(): Mode {
  const saved = localStorage.getItem(KEY)
  if (saved === "light" || saved === "dark") return saved
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

export function useTheme() {
  const [mode, setMode] = useState<Mode>(initial)

  useEffect(() => {
    document.documentElement.classList.toggle("dark", mode === "dark")
    localStorage.setItem(KEY, mode)
  }, [mode])

  const toggle = useCallback(() => {
    const next: Mode = mode === "dark" ? "light" : "dark"
    // The new look opens as a circle from the button, where the browser supports it.
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
    if (doc.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) doc.startViewTransition(() => setMode(next))
    else setMode(next)
  }, [mode])

  return { mode, toggle }
}
