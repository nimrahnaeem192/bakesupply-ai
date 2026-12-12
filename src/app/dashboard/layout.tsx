import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getCurrentSession } from "@/lib/security/session";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  if (
    session.role !== UserRole.PLATFORM_ADMIN &&
    session.role !== UserRole.SUPPLIER_OWNER &&
    session.role !== UserRole.SUPPLIER_STAFF
  ) {
    const custSlug = session.customerProfiles[0]?.supplierSlug;
    redirect(custSlug ? `/s/${custSlug}` : "/");
  }

  const activeMembership =
    session.memberships.find((m) => m.supplierId === session.activeSupplierId) ??
    session.memberships[0];

  return (
    <DashboardShell
      supplierName={activeMembership?.businessName ?? "Platform Admin"}
      supplierSlug={activeMembership?.supplierSlug ?? ""}
      userEmail={session.email}
    >
      {children}
    </DashboardShell>
  );
}
