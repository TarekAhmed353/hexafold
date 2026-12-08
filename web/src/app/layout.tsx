import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hexafold · Online Compiler Studio",
  description: "Watch C, C++ and Java programs fold through six compiler phases.",
};

const themeScript = `try{var t=localStorage.getItem("hexafold-theme");if(t==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
