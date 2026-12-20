import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { ConvexAppProvider } from "@/lib/convex/provider";
import { initObservability } from "@/lib/observability";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { ObservabilitySync } from "@/components/observability-sync";
import { Toaster } from "sonner";
import appCss from "../styles.css?url";

initObservability();

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Bazaar" },
      {
        name: "description",
        content:
          "Discover local shops, time-bound deals, suppliers, distributors and resellers on one map.",
      },
      { name: "theme-color", content: "#101114" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
      },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <ConvexAppProvider>
          <AuthProvider>
            <ObservabilitySync />
            <Outlet />
          </AuthProvider>
        </ConvexAppProvider>
        <Toaster
          theme="dark"
          position="top-center"
          toastOptions={{
            style: {
              background: "#1a1b20",
              border: "1px solid rgba(255,255,255,.08)",
              color: "#fff",
              borderRadius: 16,
            },
          }}
        />
        <Scripts />
      </body>
    </html>
  ),
});
