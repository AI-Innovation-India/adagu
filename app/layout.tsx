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
/** The icons and the share image are files in app/, which Next.js finds and links by their names. */
export const metadata: Metadata = {
  metadataBase: new URL("https://adagu.vercel.app"),
  title: TITLE,
  description: ABOUT,
  applicationName: "Adagu",
  appleWebApp: { title: "Adagu" },
  openGraph: { type: "website", siteName: "Adagu", title: TITLE, description: ABOUT, locale: "ta_IN" },
  twitter: { card: "summary_large_image", title: TITLE, description: ABOUT },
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
