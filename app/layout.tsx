import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import AppAccessGate from "@/components/AppAccessGate";
import AppBottomNavigation from "@/components/AppBottomNavigation";
import PlaceSuggestionEntryPoints from "@/components/PlaceSuggestionEntryPoints";
import PWAServiceWorker from "@/components/PWAServiceWorker";
import { DONIVERSE_NAME, DONIVERSE_TAGLINE } from "@/lib/brand";
import "./globals.css";
import "./form-controls.css";
import "./doniverse-motion.css";
import "./doniverse-campus.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: DONIVERSE_NAME,
  description: DONIVERSE_TAGLINE,
  applicationName: DONIVERSE_NAME,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      {
        url: "/favicon?v=1",
        sizes: "64x64",
        type: "image/png",
      },
      {
        url: "/icon?v=2",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    shortcut: "/favicon?v=1",
    apple: [
      {
        url: "/apple-icon?v=2",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: DONIVERSE_NAME,
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#174d31",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <PWAServiceWorker />
        <AppAccessGate>
          {children}
          <PlaceSuggestionEntryPoints />
          <AppBottomNavigation />
        </AppAccessGate>
      </body>
    </html>
  );
}
