import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BakeSupply AI — Your AI Purchasing Assistant for Bakery Supplies",
  description:
    "Multi-tenant B2B bakery procurement SaaS platform with isolated supplier workspaces, inventory intelligence, Olostep extraction, and AI purchasing chatbots.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F7F2EC] text-[#4B2E2A] font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
