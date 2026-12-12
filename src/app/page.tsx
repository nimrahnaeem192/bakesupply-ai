import Link from "next/link";
import {
  Bot,
  ChefHat,
  Database,
  Globe,
  Layers,
  Lock,
  PackageCheck,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F7F2EC] text-[#4B2E2A]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#D9C3AE] bg-[#F7F2EC]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4B2E2A] text-[#F7F2EC]">
              <ChefHat className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-[#4B2E2A]">BakeSupply AI</span>
              <p className="text-xs text-[#7A4A3A]">Your AI Purchasing Assistant for Bakery Supplies</p>
            </div>
          </div>

          <nav className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="outline" size="sm">
                Sign In
              </Button>
            </Link>
            <Link href="/onboarding">
              <Button size="sm">Register Supplier</Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main>
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="space-y-6 lg:col-span-7">
              <Badge variant="accent" className="px-3 py-1 text-xs">
                Multi-Tenant B2B Bakery Procurement SaaS
              </Badge>
              <h1 className="text-4xl font-extrabold tracking-tight text-[#4B2E2A] sm:text-5xl">
                An isolated AI purchasing workspace for every bakery supplier.
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-[#7A4A3A] sm:text-lg">
                BakeSupply AI equips each wholesale bakery supplier with an independent business
                workspace, Olostep-powered catalogue extraction, multi-source inventory tracking,
                and a dedicated AI purchasing chatbot that never crosses supplier boundaries.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/onboarding">
                  <Button size="lg">Launch Supplier Workspace</Button>
                </Link>
                <Link href="/dashboard">
                  <Button variant="secondary" size="lg">
                    Supplier Dashboard
                  </Button>
                </Link>
                <Link href="/s/artisan-cocoa">
                  <Button variant="outline" size="lg">
                    Demo Portal: Artisan Cocoa
                  </Button>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <Card className="border-[#B98B6A] bg-[#E9D8C6]">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldCheck className="h-5 w-5 text-[#7A4A3A]" />
                    Strict Single-Supplier Isolation
                  </CardTitle>
                  <CardDescription>
                    Every tenant operates with separate catalogues, prices, stock, and AI retrieval.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="rounded-lg border border-[#D9C3AE] bg-[#F7F2EC] p-3">
                    <div className="font-semibold text-[#4B2E2A]">Supplier A Workspace</div>
                    <p className="text-xs text-[#7A4A3A]">
                      Artisan Flour &amp; Cocoa Co. — dedicated chatbot at{" "}
                      <Link href="/s/artisan-cocoa" className="underline font-medium">
                        /s/artisan-cocoa
                      </Link>
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#D9C3AE] bg-[#F7F2EC] p-3">
                    <div className="font-semibold text-[#4B2E2A]">Supplier B Workspace</div>
                    <p className="text-xs text-[#7A4A3A]">
                      Golden Grain Wholesale — dedicated chatbot at{" "}
                      <Link href="/s/golden-grain" className="underline font-medium">
                        /s/golden-grain
                      </Link>
                    </p>
                  </div>
                  <p className="text-xs text-[#7A4A3A]">
                    No shared multi-supplier marketplace. Tenant ID is enforced at both PostgreSQL
                    foreign-key and pgvector retrieval layers.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Core Capabilities */}
        <section className="border-t border-[#D9C3AE] bg-[#E9D8C6]/45 py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10">
              <h2 className="text-2xl font-bold text-[#4B2E2A]">Phase 1 Platform Foundation</h2>
              <p className="mt-1 text-sm text-[#7A4A3A]">
                Built for accuracy, tenant security, and real bakery procurement workflows.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  icon: Globe,
                  title: "Olostep Catalogue Extraction",
                  desc: "Discover, map, crawl, and review website product data with SSRF protection, pagination, and duplicate detection—without guessing stock.",
                },
                {
                  icon: PackageCheck,
                  title: "All 3 Inventory Methods",
                  desc: "Synchronize via documented Supplier APIs, validated CSV/Excel imports with preview, or the manual inventory dashboard with freshness tracking.",
                },
                {
                  icon: Bot,
                  title: "Gemini Purchasing Chatbot",
                  desc: "Smart ingredient matching (exact vs. alternatives separated), recipe scaling with disclosed sample recipes, pack math, and product comparison.",
                },
                {
                  icon: Lock,
                  title: "Multi-Tenant Security",
                  desc: "Composite tenant foreign keys, scrypt passwords, HTTP-only signed sessions, server-side RBAC, Zod validation, and full audit logging.",
                },
                {
                  icon: Database,
                  title: "PostgreSQL + pgvector RAG",
                  desc: "Vector similarity and structured filtering strictly isolated by supplierId across knowledge chunks, products, and chat histories.",
                },
                {
                  icon: Layers,
                  title: "Verified Pack & Unit Engine",
                  desc: "Converts kg/g, L/ml, pieces, boxes, cartons, and packs only when verified—never inventing unverified pack conversions.",
                },
              ].map((item) => (
                <Card key={item.title} className="bg-[#F7F2EC]">
                  <CardHeader>
                    <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-[#4B2E2A] text-[#F7F2EC]">
                      <item.icon className="h-4 w-4" />
                    </div>
                    <CardTitle className="text-base">{item.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-[#7A4A3A]">{item.desc}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#D9C3AE] bg-[#4B2E2A] py-6 text-[#E9D8C6]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#B98B6A]" />
            <span>BakeSupply AI — Your AI Purchasing Assistant for Bakery Supplies</span>
          </div>
          <span>Phase 1 Foundation &bull; Isolated Multi-Tenant SaaS</span>
        </div>
      </footer>
    </div>
  );
}
