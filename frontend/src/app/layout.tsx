import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./globals.css";
import "./workspace.css";
import "./night.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "TwinLabs — Local-First AI Twin for Telegram & WhatsApp",
  description:
    "Turn chaotic group chats and voice notes into structured tasks, encrypted local memory, and LoRA-personalized draft replies.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html:
          "try{if(localStorage.getItem('twinlabs-theme')==='dark')document.documentElement.classList.add('dark')}catch{}"
        }} />
      </head>
      <body
        className={`${inter.className} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
