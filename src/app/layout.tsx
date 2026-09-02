import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AppBar } from "@/components/ui/AppBar";
import { TabBar } from "@/components/ui/TabBar";
import { ServiceWorker } from "@/components/ServiceWorker";
import { AuthGate } from "@/components/AuthGate";
import { NetworkBanner } from "@/components/NetworkBanner";

// Switzer reads as language and carries tabular figures, so the log columns
// line up without a second face doing the small numbers. Self-hosted from
// src/fonts, which puts it under /_next/ where the service worker already
// caches the shell — so the type survives aeroplane mode with the app.
const switzer = localFont({
  variable: "--font-switzer",
  display: "swap",
  src: [
    { path: "../fonts/Switzer-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/Switzer-500.woff2", weight: "500", style: "normal" },
    { path: "../fonts/Switzer-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/Switzer-700.woff2", weight: "700", style: "normal" },
  ],
});

// Clash Display is compact and squared, like a number stamped into a plate.
// The mono it replaced said the same words in half again the width, which on
// a phone is the difference between a title and a headline. Short strings
// only: screen titles, hero numbers.
const clash = localFont({
  variable: "--font-clash",
  display: "swap",
  src: [
    { path: "../fonts/ClashDisplay-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/ClashDisplay-700.woff2", weight: "700", style: "normal" },
  ],
});

export const metadata: Metadata = {
  title: "Arian",
  description: "Weighted calisthenics training log. Body plus plate, every set.",
  applicationName: "Arian",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Arian",
    statusBarStyle: "black",
  },
  // Next emits mobile-web-app-capable. Older iOS still reads the apple- form.
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#14120f",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${switzer.variable} ${clash.variable}`}>
      <body>
        <ServiceWorker />
        <AppBar />
        <main
          className="mx-auto w-full max-w-screen-sm px-4"
          style={{
            paddingTop: "var(--app-bar-h)",
            paddingBottom: "calc(var(--tab-bar-h) + env(safe-area-inset-bottom) + 16px)",
          }}
        >
          <NetworkBanner />
          <AuthGate>{children}</AuthGate>
        </main>
        <TabBar />
      </body>
    </html>
  );
}
