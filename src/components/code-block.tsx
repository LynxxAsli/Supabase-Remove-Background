import { useState } from "react"
import { Check, Copy, Download } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export async function copyText(text: string, what = "Copied") {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(what)
    return true
  } catch {
    toast.error("Couldn't copy. Select the text and copy it by hand.")
    return false
  }
}

const darkGhost = "text-white/80 hover:bg-white/10 hover:text-white"

/** A titled code panel with Copy (and optionally Download). */
export function CodeBlock({
  code,
  title,
  filename,
  className,
  maxHeight = "28rem",
}: {
  code: string
  title?: string
  filename?: string
  className?: string
  maxHeight?: string
}) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    if (await copyText(code, `${title || "Code"} copied`)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    }
  }
  const download = () => {
    if (!filename) return
    const url = URL.createObjectURL(new Blob([code], { type: "text/plain" }))
    const a = Object.assign(document.createElement("a"), { href: url, download: filename.split("/").pop() })
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className={cn("overflow-hidden rounded-[18px] bg-[#111] text-[#eaeae6] dark:bg-black dark:ring-1 dark:ring-white/10", className)}>
      <div className="flex items-center gap-2 border-b border-white/10 py-2 pr-2 pl-4">
        <span className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
        </span>
        <span className="ml-2 truncate font-mono text-xs text-white/55">{filename || title}</span>
        <span className="ml-auto flex gap-1">
          {filename && (
            <Button size="sm" variant="ghost" className={darkGhost} onClick={download} aria-label={`Download ${filename}`}>
              <Download /> <span className="hidden sm:inline">Download</span>
            </Button>
          )}
          <Button size="sm" variant="ghost" className={darkGhost} onClick={copy}>
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
          </Button>
        </span>
      </div>
      <pre className="overflow-auto p-4 font-mono text-[0.75rem] leading-relaxed" style={{ maxHeight }}>
        <code>{code}</code>
      </pre>
    </div>
  )
}

/** A one-line command with a copy button. */
export function CommandLine({ command, className }: { command: string; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2 rounded-[14px] bg-[#111] py-1.5 pr-1.5 pl-4 font-mono text-xs text-[#eaeae6] dark:bg-black dark:ring-1 dark:ring-white/10", className)}>
      <span className="text-white/40 select-none">$</span>
      <span className="min-w-0 flex-1 truncate" title={command}>
        {command}
      </span>
      <Button size="icon-sm" variant="ghost" className={darkGhost} onClick={() => copyText(command, "Command copied")} aria-label="Copy command">
        <Copy />
      </Button>
    </div>
  )
}
