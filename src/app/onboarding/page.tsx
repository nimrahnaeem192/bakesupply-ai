"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ChefHat, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supplierOnboardingSchema } from "@/lib/validation/schemas";

type OnboardingFormValues = z.infer<typeof supplierOnboardingSchema>;

export default function OnboardingPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingFormValues>({
    resolver: zodResolver(supplierOnboardingSchema),
    defaultValues: {
      chatbotName: "BakeSupply Assistant",
      chatbotGreeting:
        "Welcome! Ask me about our bakery ingredients, pack sizes, prices, or recipes.",
    },
  });

  const logoUrl = watch("logoUrl");

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setServerError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload/logo", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || "Failed to upload logo.");
        return;
      }
      setValue("logoUrl", data.url);
    } catch {
      setServerError("Error uploading logo image.");
    } finally {
      setUploadingLogo(false);
    }
  }

  async function onSubmit(values: OnboardingFormValues) {
    setServerError(null);
    try {
      const res = await fetch("/api/auth/register-supplier", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || "Supplier registration failed.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setServerError("Network error during supplier onboarding.");
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F2EC] px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4B2E2A] text-[#F7F2EC]">
              <ChefHat className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#4B2E2A]">Supplier Workspace Onboarding</h1>
              <p className="text-xs text-[#7A4A3A]">
                Create an isolated business workspace and dedicated AI purchasing chatbot.
              </p>
            </div>
          </Link>
          <Link href="/login">
            <Button variant="outline" size="sm">
              Already registered? Sign In
            </Button>
          </Link>
        </div>

        <Card className="border-[#B98B6A] bg-[#E9D8C6]">
          <CardHeader>
            <CardTitle>Business &amp; Chatbot Setup</CardTitle>
            <CardDescription>
              All fields below belong strictly to your supplier tenant and are never shared across
              other suppliers.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              {serverError && (
                <div className="rounded-md border border-[#8F2D22]/40 bg-[#8F2D22]/10 p-3 text-sm text-[#8F2D22]">
                  {serverError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="businessName">Business Name *</Label>
                  <Input id="businessName" {...register("businessName")} placeholder="Artisan Flour & Cocoa Co." />
                  {errors.businessName && <p className="text-xs text-[#8F2D22]">{errors.businessName.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ownerName">Owner Full Name *</Label>
                  <Input id="ownerName" {...register("ownerName")} placeholder="Clara Vance" />
                  {errors.ownerName && <p className="text-xs text-[#8F2D22]">{errors.ownerName.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email">Business Contact Email *</Label>
                  <Input id="email" type="email" {...register("email")} placeholder="owner@yourbakery.com" />
                  {errors.email && <p className="text-xs text-[#8F2D22]">{errors.email.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password (min 8 chars) *</Label>
                  <Input id="password" type="password" {...register("password")} placeholder="••••••••" />
                  {errors.password && <p className="text-xs text-[#8F2D22]">{errors.password.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contactPhone">Contact Phone</Label>
                  <Input id="contactPhone" {...register("contactPhone")} placeholder="+1-555-0101" />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="websiteUrl">Website URL (for Olostep Discovery)</Label>
                  <Input id="websiteUrl" {...register("websiteUrl")} placeholder="https://yoursuppliersite.com" />
                  {errors.websiteUrl && <p className="text-xs text-[#8F2D22]">{errors.websiteUrl.message}</p>}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="description">Business Description</Label>
                <Textarea
                  id="description"
                  {...register("description")}
                  placeholder="Describe your wholesale bakery supply specialties..."
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="addressLine1">Street Address</Label>
                  <Input id="addressLine1" {...register("addressLine1")} placeholder="420 Roastery Lane" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="city">City</Label>
                  <Input id="city" {...register("city")} placeholder="Portland" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="country">Country</Label>
                  <Input id="country" {...register("country")} placeholder="USA" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="postalCode">Postal Code</Label>
                  <Input id="postalCode" {...register("postalCode")} placeholder="97209" />
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-[#D9C3AE] bg-[#F7F2EC] p-4">
                <Label>Business Logo (PNG, JPEG, WEBP &le; 2 MB)</Label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#B98B6A] bg-[#E9D8C6] px-3 py-2 text-xs font-medium text-[#4B2E2A] hover:bg-[#D9C3AE]">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingLogo ? "Uploading..." : "Upload Logo"}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleLogoUpload} />
                  </label>
                  <Input
                    {...register("logoUrl")}
                    placeholder="Or paste logo URL / uploaded path"
                    className="max-w-sm"
                  />
                  {logoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl} alt="Logo preview" className="h-10 w-10 rounded-md border border-[#B98B6A] object-cover" />
                  )}
                </div>
              </div>

              <div className="space-y-4 rounded-lg border border-[#D9C3AE] bg-[#F7F2EC] p-4">
                <h3 className="font-semibold text-[#4B2E2A]">Business-Specific Chatbot Settings</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="chatbotName">Chatbot Display Name</Label>
                    <Input id="chatbotName" {...register("chatbotName")} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="chatbotGreeting">Welcome Greeting</Label>
                    <Input id="chatbotGreeting" {...register("chatbotGreeting")} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="chatbotInstructions">Supplier AI Instructions &amp; Rules</Label>
                  <Textarea
                    id="chatbotInstructions"
                    {...register("chatbotInstructions")}
                    placeholder="E.g. Minimum order $100. Always disclose pack weights and lead times."
                  />
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Isolated Supplier Workspace
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
