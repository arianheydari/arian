import type { Metadata, Viewport } from "next";
import { Outfit, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppBar } from "@/components/ui/AppBar";
import { TabBar } from "@/components/ui/TabBar";
import { ServiceWorker } from "@/components/ServiceWorker";
import { AuthGate } from "@/components/AuthGate";
import { NetworkBanner } from "@/components/NetworkBanner";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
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
    statusBarStyle: "default",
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
  themeColor: "#f2f3f5",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${outfit.variable} ${jetbrains.variable}`}>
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
