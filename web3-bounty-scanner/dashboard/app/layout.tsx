import type { Metadata } from "next";
import { Nav } from "@/components/nav";
import "./globals.css";

// Uses the system font stack (see globals.css) instead of next/font/google
// so the production build doesn't need network access to fonts.googleapis.com -
// this dashboard runs fully self-hosted alongside the rest of the stack.
export const metadata: Metadata = {
  title: "Web3 Bounty Scanner Dashboard",
  description:
    "Browse, sort, and filter bounty programs discovered by the Web3 Bug Bounty Scanner.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-muted/30">
        <Nav />
        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-6">
          {children}
        </main>
      </body>
    </html>
  );
}
