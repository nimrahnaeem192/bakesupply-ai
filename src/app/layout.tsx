import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BakeSupply AI — Your AI Purchasing Assistant for Bakery Supplies",
  description:
    "BakeSupply AI gives bakery suppliers a branded portal where customers can browse their catalogue, check real availability, and order with help from an AI purchasing assistant.",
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
