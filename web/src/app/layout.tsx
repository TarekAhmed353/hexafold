import type { Metadata } from "next";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hexafold: six-phase compiler for C, C++ and Java",
  description:
    "Hexafold compiles C, C++ and Java subsets through six phases built with Flex and Bison: lexing, parsing, semantic analysis, three-address code, optimization and x86-64 code generation.",
};

/* Runs before the page paints so the saved theme never flashes */
const themeScript = `(function(){try{var t=localStorage.getItem("hexafold-theme");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="light"}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen bg-bg text-ink antialiased">{children}</body>
    </html>
  );
}
