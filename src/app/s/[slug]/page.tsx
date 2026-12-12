import { SupplierPortalClient } from "@/components/portal/SupplierPortalClient";

export default async function SupplierPortalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <SupplierPortalClient slug={slug} />;
}
