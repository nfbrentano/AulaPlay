import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Script from "next/script";
import { AuthProvider } from "@/components/AuthProvider";
import { ServiceWorkerCleanup } from "@/components/ServiceWorkerCleanup";
import { ThemeProvider } from "@/components/ThemeProvider";
import { THEME_PRE_HYDRATION_SCRIPT } from "@/lib/theme-storage";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light",
  themeColor: "#4f46e5",
};

export const metadata: Metadata = {
  title: "AulaPlay — Slides em Jogos Interativos",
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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="min-h-dvh antialiased bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Script
          id="aulaplay-theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: THEME_PRE_HYDRATION_SCRIPT }}
        />
        <ServiceWorkerCleanup />
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
