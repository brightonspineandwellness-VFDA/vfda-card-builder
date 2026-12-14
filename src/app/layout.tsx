import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { themeCss } from "@/lib/theme";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Headings (Option B "training track" look).
const display = Space_Grotesk({
  variable: "--font-display-face",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "VFDA Card Builder",
  description: "Build your VA's Trello training cards with VFDA",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable} h-full antialiased`}>
      <head>
        {/* The theme's colors and sizes (src/lib/theme.ts). */}
        <style dangerouslySetInnerHTML={{ __html: themeCss() }} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
