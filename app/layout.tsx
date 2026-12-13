import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpenLY — Turn GitHub issues into your next contribution",
  description:
    "Paste a GitHub repository, understand its issues, and start contributing with AI assistance.",
};

const themeScript = `
(function () {
  try {
    var stored = localStorage.getItem("openly-theme");
    var theme = stored === "dark" || stored === "light" ? stored : "light";
    document.documentElement.dataset.theme = theme;
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
