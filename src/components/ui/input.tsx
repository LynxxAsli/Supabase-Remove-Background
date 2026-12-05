import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-[14px] border border-input bg-card px-3.5 text-sm transition-colors outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring disabled:opacity-50 aria-invalid:border-bad",
        className,
      )}
      {...props}
    />
  )
}

export { Input }
