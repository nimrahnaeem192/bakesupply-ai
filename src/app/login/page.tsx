"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChefHat, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }

      const role = data.user?.role;
      if (role === "BAKERY_CUSTOMER") {
        const slug = data.user?.customerProfiles?.[0]?.slug;
        router.push(slug ? `/s/${slug}` : "/");
      } else {
        router.push("/dashboard");
      }
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F2EC] p-4">
      <Card className="w-full max-w-md border-[#B98B6A] bg-[#E9D8C6]">
        <CardHeader className="space-y-2 text-center">
          <Link href="/" className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#4B2E2A] text-[#F7F2EC]">
            <ChefHat className="h-6 w-6" />
          </Link>
          <CardTitle className="text-2xl">Sign in to BakeSupply AI</CardTitle>
          <CardDescription>
            Access your isolated supplier workspace or bakery customer portal.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            {error && (
              <div className="rounded-md border border-[#8F2D22]/40 bg-[#8F2D22]/10 p-3 text-sm text-[#8F2D22]">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email">Email Address</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@artisancocoa.demo"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign In
            </Button>
          </form>

          <div className="mt-5 space-y-2 border-t border-[#D9C3AE] pt-4 text-center text-xs text-[#7A4A3A]">
            <p>
              New bakery supplier?{" "}
              <Link href="/onboarding" className="font-semibold text-[#4B2E2A] underline">
                Register your workspace
              </Link>
            </p>
            <p>
              Seeded dev accounts (when DB seeded): <code className="font-mono">owner@artisancocoa.demo</code> /{" "}
              <code className="font-mono">SupplierA123!</code>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
