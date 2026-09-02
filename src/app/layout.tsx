import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Martian_Mono } from "next/font/google";
import "./globals.css";
import { AppBar } from "@/components/ui/AppBar";
import { TabBar } from "@/components/ui/TabBar";
import { ServiceWorker } from "@/components/ServiceWorker";
import { AuthGate } from "@/components/AuthGate";
import { NetworkBanner } from "@/components/NetworkBanner";

// Instrument Sans reads as language and carries tabular figures, so the log
// columns line up without a second mono face doing the small numbers.
const instrument = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
  display: "swap",
});

// Martian Mono is wide and mechanical, like a number stamped into a plate.
// It is spent only on short strings: titles, hero numbers, eyebrows.
const martian = Martian_Mono({
  variable: "--font-martian",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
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
    <html lang="en" className={`${instrument.variable} ${martian.variable}`}>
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
