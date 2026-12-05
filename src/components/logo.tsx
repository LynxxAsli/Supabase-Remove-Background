import { cn } from "@/lib/utils"

/** The mark: a subject (the dot) lifted out of its background (the dashed frame that's left behind). Takes the text colour. */
export function Mark({ className }: { className?: string }) {
  return (
    <span className={cn("relative grid size-8 place-items-center rounded-[10px] bg-foreground text-background", className)} aria-hidden>
      <span className="absolute size-[62%] rounded-[5px] border-[1.5px] border-dashed border-background/40" />
      <span className="size-[34%] rounded-full bg-background" />
    </span>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <Mark />
      <span className="font-heading text-[0.95rem] leading-none font-semibold tracking-tight whitespace-nowrap">
        Cutting Clean Data<span className="text-muted-foreground">.</span>
      </span>
    </span>
  )
}
