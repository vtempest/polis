import type { Metadata } from "next";
import { Figtree, Fraunces } from "next/font/google";
import { WalletLogin } from "@/components/WalletLogin";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display-loaded",
});

const body = Figtree({
  subsets: ["latin"],
  variable: "--font-body-loaded",
});

export const metadata: Metadata = {
  title: "DRepPolis",
  description:
    "Cardano governance threads with wallet login and Polis-style opinion clustering on Cloudflare Workers.",
};

export const revalidate = 30;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full`}>
      <body
        className="min-h-full"
        style={
          {
            "--font-display": "var(--font-display-loaded), Georgia, serif",
            "--font-body": "var(--font-body-loaded), sans-serif",
          } as React.CSSProperties
        }
      >
        <div className="shell">
          <header className="site-header">
            <a className="brand" href="/">
              DRep<span>Polis</span>
            </a>
            <WalletLogin network="preprod" />
          </header>
          {children}
        </div>
      </body>
    </html>
  );
}
