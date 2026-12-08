import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CivicPay Invoice Verifier — City Council AP Tool",
  description:
    "AI-assisted invoice extraction with deterministic math, policy, and duplicate-payment checks for council accounts payable clerks.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
