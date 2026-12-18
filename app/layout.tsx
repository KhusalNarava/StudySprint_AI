import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Inter (SIL Open Font License, app/fonts/Inter-OFL.txt), variable weight, Latin subset.
// The file ships with the app; nothing is fetched from a font service at build or run time.
const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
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
    { media: "(prefers-color-scheme: light)", color: "#f7f7f8" }, // tokens-allow: meta tag needs a literal (--canvas)
    { media: "(prefers-color-scheme: dark)", color: "#010102" }, // tokens-allow: meta tag needs a literal (--canvas)
  ],
  colorScheme: "dark light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} antialiased`}>
      <body className="min-h-dvh bg-canvas font-sans text-base text-ink">
        {children}
      </body>
    </html>
  );
}
