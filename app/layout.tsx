import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpenLY — Turn GitHub issues into your next contribution",
  description:
    "Paste a GitHub repository, understand its issues, and start contributing with AI assistance.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
