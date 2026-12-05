import { lazy, StrictMode, Suspense, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { createBrowserRouter, RouterProvider } from "react-router-dom"
import { Toaster } from "sonner"

import "@fontsource/manrope/400.css"
import "@fontsource/manrope/500.css"
import "@fontsource/manrope/600.css"
import "@fontsource/manrope/700.css"
import "@fontsource/sora/500.css"
import "@fontsource/sora/600.css"
import "@fontsource/sora/700.css"
import "./index.css"

import { SiteLayout } from "@/components/site-layout"
import HomePage from "@/pages/home"

const CutPage = lazy(() => import("@/pages/cut"))
const SetupPage = lazy(() => import("@/pages/setup"))
const DocsPage = lazy(() => import("@/pages/docs"))
const NotFoundPage = lazy(() => import("@/pages/not-found"))

const page = (node: ReactNode) => <Suspense fallback={<div className="min-h-[60vh]" />}>{node}</Suspense>

const router = createBrowserRouter([
  {
    element: <SiteLayout />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/cut", element: page(<CutPage />) },
      { path: "/setup", element: page(<SetupPage />) },
      { path: "/docs", element: page(<DocsPage />) },
      { path: "*", element: page(<NotFoundPage />) },
    ],
  },
])

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
    <Toaster
      position="bottom-center"
      toastOptions={{
        className: "!rounded-full !bg-foreground !text-background !border-0 !font-sans !font-semibold !text-[13px] !shadow-xl",
      }}
    />
  </StrictMode>,
)
