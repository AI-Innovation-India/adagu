import type { Metadata, Viewport } from "next";
import { Anek_Tamil } from "next/font/google";
import type { ReactNode } from "react";
import { Header } from "../components/header";
import { LangProvider } from "../components/lang";
import { SiteFooter, SiteProvider } from "../components/site";
import { isDemoOnly } from "../lib/app/live";
import "./globals.css";

const anek = Anek_Tamil({ subsets: ["tamil", "latin", "latin-ext"], display: "swap", variable: "--font" });

export const metadata: Metadata = {
  title: "Adagu · அடகு",
  description: "அடகு நகைக்கு இன்று வரை வட்டி, மொத்தத் தொகை, கடைசித் தேதி.",
  icons: { icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%2312372a'/%3E%3Ccircle cx='16' cy='17' r='8' fill='none' stroke='%23ffe3a3' stroke-width='4'/%3E%3C/svg%3E" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#12372a", colorScheme: "light" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ta" className={anek.variable}>
      <body>
        <LangProvider>
          <SiteProvider demoOnly={isDemoOnly()}>
            <Header />
            {children}
            <SiteFooter />
          </SiteProvider>
        </LangProvider>
      </body>
    </html>
  );
}
