import { SupplierPortalClient } from "@/components/portal/SupplierPortalClient";

export default async function SupplierPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ register?: string }>;
}) {
  const { slug } = await params;
  const { register } = await searchParams;
  return (
    <SupplierPortalClient
      slug={slug}
      initialAuthMode={register === "1" ? "register" : "login"}
    />
  );
}
