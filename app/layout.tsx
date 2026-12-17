import type { Metadata, Viewport } from "next";
import "./globals.css";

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
    { media: "(prefers-color-scheme: light)", color: "#f6f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#121311" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="antialiased">
      <body className="min-h-dvh bg-canvas font-sans text-base text-ink">
        {children}
      </body>
    </html>
  );
}
