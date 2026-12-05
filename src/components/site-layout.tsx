import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { Link, NavLink, Outlet, useLocation } from "react-router-dom"
import { Menu, Moon, Sun, X } from "lucide-react"

import { GithubIcon } from "@/components/github-icon"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/hooks/use-theme"
import { AUTHOR, REPO_URL } from "@/lib/site"
import { cn } from "@/lib/utils"

const NAV = [
  { to: "/", label: "Home" },
  { to: "/cut", label: "Cut out" },
  { to: "/setup", label: "Set up" },
  { to: "/docs", label: "Docs" },
]

/** Pill nav whose dark pill glides to the active item (like the reference app's top bar). */
function PillNav() {
  const { pathname } = useLocation()
  const wrap = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null)

  useLayoutEffect(() => {
    const place = () => {
      const el = wrap.current?.querySelector<HTMLElement>("a[aria-current='page']")
      setPill(el ? { left: el.offsetLeft, width: el.offsetWidth } : null)
    }
    place()
    document.fonts?.ready.then(place)
    window.addEventListener("resize", place)
    return () => window.removeEventListener("resize", place)
  }, [pathname])

  return (
    <div ref={wrap} className="relative hidden items-center rounded-full bg-secondary p-1 md:flex">
      {pill && (
        <span
          className="absolute top-1 bottom-1 rounded-full bg-primary transition-[left,width] duration-500 [transition-timing-function:var(--spring)]"
          style={{ left: pill.left, width: pill.width }}
          aria-hidden
        />
      )}
      {NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.to === "/"}
          className={({ isActive }) =>
            cn(
              "relative z-10 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors duration-300",
              isActive ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )
          }
        >
          {n.label}
        </NavLink>
      ))}
    </div>
  )
}

export function SiteLayout() {
  const { mode, toggle } = useTheme()
  const { pathname, hash } = useLocation()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  useEffect(() => {
    setOpen(false)
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo({ top: 0 })
  }, [pathname, hash])

  return (
    <div className="flex min-h-dvh flex-col">
      <header
        className={cn(
          "sticky top-0 z-40 transition-[background-color,box-shadow] duration-300",
          scrolled && "bg-background/75 shadow-[0_1px_0_var(--border)] backdrop-blur-xl",
        )}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-5">
          <Link to="/" aria-label="Cutting Clean Data, home">
            <Logo />
          </Link>
          <div className="flex flex-1 justify-center">
            <PillNav />
          </div>
          <div className="flex items-center gap-1.5">
            <Button asChild variant="ghost" size="icon" className="hidden sm:inline-flex" aria-label="Source on GitHub">
              <a href={REPO_URL} target="_blank" rel="noreferrer">
                <GithubIcon />
              </a>
            </Button>
            <Button variant="ghost" size="icon" onClick={toggle} aria-label={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
              {mode === "dark" ? <Sun /> : <Moon />}
            </Button>
            <Button variant="secondary" size="icon" className="md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
              {open ? <X /> : <Menu />}
            </Button>
          </div>
        </div>
        {open && (
          <nav className="rise mx-5 mb-3 grid gap-1 rounded-[22px] bg-card p-2 shadow-lg md:hidden">
            {NAV.map((n, i) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === "/"}
                style={{ "--i": i } as CSSProperties}
                className={({ isActive }) =>
                  cn("rounded-full px-4 py-2.5 text-sm font-semibold", isActive ? "bg-primary text-primary-foreground" : "hover:bg-secondary")
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mx-auto mt-24 w-full max-w-6xl px-5 pb-10">
        <div className="flex flex-col gap-4 border-t pt-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            Free and open source (MIT). Made for students and hobby builders. Photos are cut out on your device and never sent to us.
            <br className="hidden sm:block" /> Built by{" "}
            <a href={AUTHOR.url} target="_blank" rel="noreferrer" className="font-medium text-foreground hover:underline">
              {AUTHOR.name}
            </a>
            . Not affiliated with Supabase.
          </p>
          <div className="flex gap-4">
            <Link to="/docs" className="hover:text-foreground">
              Docs
            </Link>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-foreground">
              GitHub
            </a>
            <Link to="/docs#safety" className="hover:text-foreground">
              Is it safe?
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
