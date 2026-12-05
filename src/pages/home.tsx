import type { CSSProperties } from "react"
import { Link } from "react-router-dom"
import { ArrowRight, Bot, Code2, Database, IdCard, ImageIcon, Scissors, ShieldCheck, Terminal } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { KEEP_AWAKE_URL, SHRINK_URL } from "@/lib/site"

const i = (n: number) => ({ "--i": n }) as CSSProperties

/** The hero picture: a drawn portrait whose background is wiped away, leaving the see-through squares. */
function CutCard() {
  return (
    <div className="panel p-3 sm:p-4">
      <div className="soft-card overflow-hidden">
        <div className="checker relative aspect-[4/3] overflow-hidden">
          {/* The background that gets removed */}
          <div className="wipe absolute inset-0" style={{ clipPath: "inset(0 50% 0 0)" }} aria-hidden>
            <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="size-full">
              <defs>
                <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#f7d9a8" />
                  <stop offset="1" stopColor="#ec9f7a" />
                </linearGradient>
              </defs>
              <rect width="400" height="300" fill="url(#sky)" />
              <circle cx="86" cy="78" r="30" fill="#fff3d6" />
              <path d="M0 210 Q70 150 150 200 T300 180 T400 200 V300 H0Z" fill="#b9785f" />
              <path d="M0 250 Q110 200 210 245 T400 235 V300 H0Z" fill="#7d5a6b" />
            </svg>
          </div>
          <span className="wipe-line absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,.2)]" style={{ left: "50%" }} aria-hidden />
          {/* The subject that stays */}
          <svg viewBox="0 0 400 300" className="absolute inset-0 size-full" role="img" aria-label="A portrait with half of its background removed">
            <path d="M118 300 C118 232 156 204 200 204 C244 204 282 232 282 300Z" fill="#2f5fd0" />
            <path d="M178 196 h44 v22 a22 22 0 0 1 -44 0z" fill="#e2a981" />
            <circle cx="200" cy="150" r="52" fill="#eeb992" />
            <path d="M148 147 A52 52 0 0 1 252 147 C238 124 218 116 200 119 C182 116 162 124 148 147Z" fill="#2a211c" />
          </svg>
          <span className="absolute top-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">Original</span>
          <span className="absolute top-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">Cutout</span>
        </div>
        <div className="flex items-center gap-3 p-4 sm:p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary">
            <Scissors className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-semibold">class-photo-cutout.webp</p>
            <p className="truncate font-mono text-xs text-muted-foreground">1200×900 · 87 KB · transparent</p>
          </div>
          <Badge variant="ok" className="ml-auto">
            cut out
          </Badge>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-3">
        {[
          ["4 MB", "AI model, downloaded once"],
          ["~1 s", "per photo, on your device"],
          ["$0", "no API key, no sign-up"],
        ].map(([big, small], n) => (
          <div key={n} className="rounded-[18px] bg-card/60 px-4 py-3">
            <p className="font-heading text-lg font-semibold">{big}</p>
            <p className="text-xs text-muted-foreground">{small}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

const WAYS = [
  {
    icon: Scissors,
    title: "Cut out in the browser",
    tag: "Start here",
    text: "Drop photos, pick a background and a frame, compare with the original, then download or upload straight to your bucket.",
    to: "/cut",
    cta: "Open Cut out",
  },
  {
    icon: Code2,
    title: "One file in your app",
    text: "Copy cutout.js into your project. removeBackground(file) works on every photo your users pick. Nothing to install, no API key.",
    to: "/setup?tab=app",
    cta: "See the code",
  },
  {
    icon: IdCard,
    title: "ID photos and product shots",
    text: "Ready-made recipes: 2×2 and passport photos on white or blue, square product pictures, profile pictures, blurred backgrounds.",
    to: "/setup?tab=recipes",
    cta: "See the recipes",
  },
  {
    icon: Terminal,
    title: "CLI for whole folders",
    text: "Cut out a folder of class photos or a product catalogue in one command, on your own computer, and upload the results.",
    to: "/setup?tab=cli",
    cta: "See the commands",
  },
  {
    icon: Bot,
    title: "AI prompt",
    text: "Paste one prompt into Claude, ChatGPT, Cursor or Copilot and let it add background removal to your app's upload form.",
    to: "/setup?tab=prompt",
    cta: "Get the prompt",
  },
  {
    icon: Database,
    title: "A bucket for cutouts",
    text: "Generated SQL for a Supabase Storage bucket with a size limit, allowed types and upload rules. Private for ID photos.",
    to: "/setup?tab=bucket",
    cta: "Build the SQL",
  },
]

const MODEL_ROWS = [
  ["Fast", "4 MB", "People, pets, products, objects", "A little soft around hair and fur", "≈ 1 s"],
  ["Quality", "42 MB", "People first; clear single objects", "Clean, sharp edges", "≈ 3–9 s"],
  ["Portrait", "25 MB", "People only (head and shoulders)", "Keeps loose hair", "≈ 1–2 s"],
]

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-10 pb-20 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
        <div className="rise">
          <p className="eyebrow" style={i(0)}>
            For students and hobby projects
          </p>
          <h1 className="mt-4 text-[2.6rem] leading-[1.02] font-semibold sm:text-6xl" style={i(1)}>
            Photo in. Background out.
          </h1>
          <p className="mt-5 max-w-lg text-lg text-muted-foreground" style={i(2)}>
            Background-removal sites limit free downloads, and their APIs charge per photo. Cutting Clean Data runs a small open-source AI model{" "}
            <i>in your browser</i> instead: unlimited cutouts, ID photos and product shots, with no account, no API key and no photo leaving your device.
          </p>
          <div className="mt-8 flex flex-wrap gap-3" style={i(3)}>
            <Button asChild size="lg">
              <Link to="/cut">
                Cut out a photo <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/setup?tab=app">
                <Code2 /> Add it to my app
              </Link>
            </Button>
          </div>
          <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground" style={i(4)}>
            <ShieldCheck className="size-4" /> Open source · runs on your device · uploads go only to your own project
          </p>
        </div>
        <div className="rise">
          <div style={i(2)}>
            <CutCard />
          </div>
        </div>
      </section>

      {/* Ways */}
      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Six ways to use it</p>
            <h2 className="mt-2 text-3xl font-semibold sm:text-4xl">One photo by hand, or every upload in your app.</h2>
          </div>
          <p className="max-w-sm text-muted-foreground">They all use the same models and the same rules, so a cutout made on this site matches one made by your app or the CLI.</p>
        </div>
        <div className="panel grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
          {WAYS.map((w) => (
            <Link key={w.title} to={w.to} className="soft-card group flex flex-col p-6 transition-transform duration-300 hover:-translate-y-0.5">
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-full bg-secondary transition-colors group-hover:bg-foreground group-hover:text-background">
                  <w.icon className="size-[18px]" />
                </span>
                {w.tag && <Badge>{w.tag}</Badge>}
              </div>
              <h3 className="mt-5 text-lg font-semibold">{w.title}</h3>
              <p className="mt-1.5 flex-1 text-sm text-muted-foreground">{w.text}</p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold">
                {w.cta} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Models */}
      <section className="mx-auto max-w-6xl px-5 py-12">
        <p className="eyebrow">Three models</p>
        <h2 className="mt-2 max-w-xl text-3xl font-semibold sm:text-4xl">Pick the one that fits the photo.</h2>
        <div className="soft-card mt-8 overflow-x-auto p-2">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-semibold">Model</th>
                <th className="p-3 font-semibold">Download (once)</th>
                <th className="p-3 font-semibold">Good for</th>
                <th className="p-3 font-semibold">Edges</th>
                <th className="p-3 text-right font-semibold">Per photo</th>
              </tr>
            </thead>
            <tbody>
              {MODEL_ROWS.map(([name, size, good, edges, speed]) => (
                <tr key={name} className="border-t">
                  <td className="p-3 font-semibold">{name}</td>
                  <td className="p-3 font-mono text-muted-foreground">{size}</td>
                  <td className="p-3 text-muted-foreground">{good}</td>
                  <td className="p-3 text-muted-foreground">{edges}</td>
                  <td className="p-3 text-right font-mono font-semibold">{speed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Times measured in Chrome on a desktop PC; phones and older laptops take longer. All three models are open source under the Apache-2.0 licence, so you
          can use them in school and commercial projects.
        </p>
      </section>

      {/* Storage */}
      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="panel grid items-center gap-6 p-6 sm:p-8 lg:grid-cols-[1fr_auto]">
          <div>
            <p className="eyebrow">Small files, too</p>
            <h2 className="mt-2 text-2xl font-semibold sm:text-3xl">A cutout doesn't have to be a huge PNG.</h2>
            <p className="mt-3 max-w-2xl text-muted-foreground">
              Most tools hand you a PNG. In our test, three 1200×900 cutouts were 639 to 826 KB as PNG and 70 to 87 KB as transparent WebP, which is what this
              project saves by default. On Supabase's free 1 GB that's the difference between about 1,500 cutouts and about 13,000.
            </p>
          </div>
          <div className="flex gap-3">
            {[
              ["PNG", "706 KB", "100%"],
              ["WebP", "78 KB", "11%"],
            ].map(([name, size, h]) => (
              <div key={name} className="flex w-24 flex-col items-center gap-2">
                <div className="hatch flex h-28 w-full items-end overflow-hidden rounded-[14px]">
                  <div className="w-full rounded-[14px] bg-foreground" style={{ height: h }} />
                </div>
                <p className="text-center text-xs">
                  <b className="block font-heading text-sm">{name}</b>
                  <span className="font-mono text-muted-foreground">{size}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA band */}
      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="relative overflow-hidden rounded-[30px] bg-foreground px-8 py-12 text-background sm:px-12">
          <div className="absolute -top-24 -right-24 size-72 rounded-full border border-dashed border-background/15" aria-hidden />
          <div className="absolute -top-8 -right-8 size-40 rounded-full border border-background/15" aria-hidden />
          <h2 className="max-w-lg text-3xl font-semibold sm:text-4xl">No more “3 free downloads left” the night before your deadline.</h2>
          <p className="mt-3 max-w-md text-background/70">
            Free and open source. Its sister projects:{" "}
            <a href={SHRINK_URL} target="_blank" rel="noreferrer" className="font-semibold text-background underline-offset-4 hover:underline">
              Shrinking Big Data
            </a>{" "}
            makes Supabase's free 1 GB last, and{" "}
            <a href={KEEP_AWAKE_URL} target="_blank" rel="noreferrer" className="font-semibold text-background underline-offset-4 hover:underline">
              Sending Little Data
            </a>{" "}
            keeps a free project from pausing.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" variant="secondary" className="bg-background text-foreground hover:bg-background/90">
              <Link to="/cut">
                <ImageIcon /> Start cutting
              </Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="text-background hover:bg-background/10">
              <Link to="/docs">Read the docs</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  )
}
