import type { Metadata, Viewport } from "next";
import { Anek_Tamil } from "next/font/google";
import type { ReactNode } from "react";
import { Header } from "../components/header";
import { LangProvider } from "../components/lang";
import { SiteFooter, SiteProvider } from "../components/site";
import { DebugPanel } from "../components/trace";
import { isDemoOnly } from "../lib/app/live";
import { appVersion } from "../lib/app/trace_log";
import "./globals.css";

const anek = Anek_Tamil({ subsets: ["tamil", "latin", "latin-ext"], display: "swap", variable: "--font" });

const TITLE = "Adagu – pawn ticket decoder";
const ABOUT = "Know what your pawn ticket or gold loan really costs, and how to pay less. அடகுச் சீட்டின் வட்டி, கடைசித் தேதி, மிச்சம்.";
/** The images are with the sample files, the only place git's privacy check allows an image. */
const SHARE = { url: "/demo-files/share.png", width: 1200, height: 630, alt: "Adagu, with the result for a sample pawn ticket: total to pay, interest and last date" };
export const metadata: Metadata = {
  metadataBase: new URL("https://adagu.vercel.app"),
  title: TITLE,
  description: ABOUT,
  applicationName: "Adagu",
  appleWebApp: { title: "Adagu" },
  icons: { icon: [{ url: "/demo-files/icon.png", type: "image/png", sizes: "192x192" }], apple: [{ url: "/demo-files/icon_apple.png", sizes: "180x180" }] },
  openGraph: { type: "website", siteName: "Adagu", title: TITLE, description: ABOUT, locale: "ta_IN", images: [SHARE] },
  twitter: { card: "summary_large_image", title: TITLE, description: ABOUT, images: [SHARE] },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#12372a", colorScheme: "light" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ta" className={anek.variable} data-version={appVersion()}>
      <body>
        <LangProvider>
          <SiteProvider demoOnly={isDemoOnly()}>
            <Header />
            <DebugPanel />
            {children}
            <SiteFooter />
          </SiteProvider>
        </LangProvider>
      </body>
    </html>
  );
}
