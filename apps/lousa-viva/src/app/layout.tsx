import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/AuthProvider";
import { LocaleProvider } from "@/components/LocaleProvider";
import { PreferencesProvider } from "@/components/PreferencesProvider";
import { RouteTitle } from "@/components/RouteTitle";
import { SkipLink } from "@/components/SkipLink";
import { ServiceWorkerCleanup } from "@/components/ServiceWorkerCleanup";
import { ThemeProvider } from "@/components/ThemeProvider";
import { THEME_PRE_HYDRATION_SCRIPT } from "@/lib/theme-storage";
import "./globals.css";

const IS_STATIC_EXPORT = process.env.NEXT_STATIC_EXPORT === "true";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // theme-color is written by the theme script, to follow the chosen theme.
  colorScheme: "light dark",
};

export const metadata: Metadata = {
  description:
    "Transforme qualquer apresentação (Google Slides, Canva, PowerPoint, PDF ou páginas web) em jogos interativos para a sala de aula.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AulaPlay",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

async function getNonce(): Promise<string | undefined> {
  // In static export mode, middleware does not run and headers() would throw
  // during prerender. Skip nonce entirely; the firebase.json CSP applies.
  if (IS_STATIC_EXPORT) {
    return undefined;
  }
  try {
    const { headers } = await import("next/headers");
    const headersList = await headers();
    return headersList.get("x-nonce") ?? undefined;
  } catch {
    return undefined;
  }
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const nonce = await getNonce();

  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="min-h-dvh antialiased bg-page text-content">
        {/* Script de pré-hidratação de tema: nonce aplicado em SSR para remover 'unsafe-inline' do CSP */}
        <script
          id="aulaplay-theme-init"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: THEME_PRE_HYDRATION_SCRIPT }}
        />
        <ServiceWorkerCleanup />
        <LocaleProvider>
          <RouteTitle />
          <SkipLink />
          <ThemeProvider>
            <PreferencesProvider>
              <AuthProvider>{children}</AuthProvider>
            </PreferencesProvider>
          </ThemeProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
