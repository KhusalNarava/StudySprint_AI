import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Atmosphere } from "@/components/system/atmosphere";
import "./globals.css";

// Plus Jakarta Sans (SIL Open Font License, app/fonts/PlusJakartaSans-OFL.txt) for the UI and headings,
// JetBrains Mono (SIL OFL, app/fonts/JetBrainsMono-OFL.txt) for numbers, timers and percentages.
// Variable weight, Latin subset, from the @fontsource-variable 5.3.1 packages. The files ship with the
// app; nothing is fetched from a font service at build or run time.
const jakarta = localFont({
  src: "./fonts/plus-jakarta-sans-latin-wght-normal.woff2",
  weight: "200 800",
  style: "normal",
  display: "swap",
  variable: "--font-jakarta",
});

const jetbrains = localFont({
  src: "./fonts/jetbrains-mono-latin-wght-normal.woff2",
  weight: "100 800",
  style: "normal",
  display: "swap",
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "StudySprint AI",
  description:
    "Log study sessions, see where your effort and confidence line up, and keep a realistic weekly plan. Your data stays in this browser.",
};

// theme-color needs literal values (a meta tag cannot read CSS variables).
// They match --canvas in app/globals.css.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6f8" }, // tokens-allow: meta tag needs a literal (--canvas)
    { media: "(prefers-color-scheme: dark)", color: "#0b0d10" }, // tokens-allow: meta tag needs a literal (--canvas)
  ],
  colorScheme: "dark light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} ${jetbrains.variable} antialiased`}>
      <body className="min-h-dvh bg-canvas font-sans text-base text-ink">
        <Atmosphere />
        {children}
      </body>
    </html>
  );
}
