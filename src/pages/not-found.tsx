import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-6xl flex-col items-center justify-center gap-4 px-5 text-center">
      <p className="eyebrow">404</p>
      <h1 className="text-4xl font-semibold">This page got cut out.</h1>
      <p className="text-muted-foreground">It doesn't exist, or it moved.</p>
      <Button asChild>
        <Link to="/">Go home</Link>
      </Button>
    </div>
  )
}
