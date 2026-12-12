import Link from "next/link";
import { SupplierStatus } from "@prisma/client";
import { ArrowRight, ChefHat, MapPin, Store } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const suppliers = await prisma.supplier.findMany({
    where: { status: SupplierStatus.ACTIVE },
    orderBy: { businessName: "asc" },
    select: {
      id: true,
      slug: true,
      businessName: true,
      description: true,
      city: true,
      country: true,
      logoUrl: true,
    },
  });

  return (
    <div className="min-h-screen bg-[#F7F2EC] text-[#4B2E2A]">
      <header className="border-b border-[#D9C3AE] bg-[#F7F2EC]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4B2E2A] text-[#F7F2EC]">
              <ChefHat className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-[#4B2E2A]">BakeSupply AI</span>
              <p className="text-xs text-[#7A4A3A]">
                Your AI Purchasing Assistant for Bakery Supplies
              </p>
            </div>
          </Link>

          <nav className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link href="/onboarding">
              <Button size="sm">I&apos;m a supplier</Button>
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <Badge variant="accent" className="px-3 py-1 text-xs">
            For bakeries
          </Badge>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#4B2E2A] sm:text-4xl">
            Find your supplier
          </h1>
          <p className="mt-2 text-sm text-[#7A4A3A] sm:text-base">
            Choose a supplier to open their portal, then create a bakery account to chat, check
            availability, and place enquiries.
          </p>
        </div>

        {suppliers.length === 0 ? (
          <Card className="mt-10 bg-[#F7F2EC]">
            <CardContent className="py-12 text-center text-sm text-[#7A4A3A]">
              No suppliers are available right now. Please check back soon.
            </CardContent>
          </Card>
        ) : (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {suppliers.map((supplier) => (
              <Card key={supplier.id} className="flex flex-col justify-between bg-[#F7F2EC]">
                <CardHeader>
                  <div className="flex items-center gap-3">
                    {supplier.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={supplier.logoUrl}
                        alt={supplier.businessName}
                        className="h-10 w-10 rounded-lg border border-[#B98B6A] object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#4B2E2A] text-[#F7F2EC]">
                        <Store className="h-5 w-5" />
                      </div>
                    )}
                    <div>
                      <CardTitle className="text-base">{supplier.businessName}</CardTitle>
                      {(supplier.city || supplier.country) && (
                        <CardDescription className="flex items-center gap-1 text-xs">
                          <MapPin className="h-3 w-3" />
                          {[supplier.city, supplier.country].filter(Boolean).join(", ")}
                        </CardDescription>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="line-clamp-3 text-sm text-[#7A4A3A]">
                    {supplier.description || "Wholesale bakery ingredients and supplies."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/s/${supplier.slug}?register=1`}>
                      <Button size="sm">
                        Create bakery account
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </Link>
                    <Link href={`/s/${supplier.slug}`}>
                      <Button size="sm" variant="outline">
                        View portal
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
