"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bot,
  Boxes,
  Building2,
  ChefHat,
  ClipboardList,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  ShoppingCart,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/catalogue", label: "Product Catalogue", icon: Package },
  { href: "/dashboard/inventory", label: "Inventory", icon: Boxes },
  { href: "/dashboard/websites", label: "Website Sources", icon: Globe },
  { href: "/dashboard/crawl-jobs", label: "Crawl Jobs", icon: RefreshCw },
  { href: "/dashboard/customers", label: "Customers", icon: Users },
  { href: "/dashboard/enquiries", label: "Enquiries", icon: ClipboardList },
  { href: "/dashboard/orders", label: "Orders", icon: ShoppingCart },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/chatbot-settings", label: "Chatbot Settings", icon: Bot },
  { href: "/dashboard/business-settings", label: "Business Settings", icon: Building2 },
];

export function DashboardShell({
  children,
  supplierName,
  supplierSlug,
  userEmail,
}: {
  children: React.ReactNode;
  supplierName: string;
  supplierSlug: string;
  userEmail: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#4B2E2A] text-[#F7F2EC]">
      <div className="flex items-center justify-between border-b border-[#7A4A3A]/60 px-5 py-4">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#B98B6A] text-[#4B2E2A]">
            <ChefHat className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-[#F7F2EC]">BakeSupply AI</div>
            <div className="truncate text-xs text-[#E9D8C6]/80">{supplierName}</div>
          </div>
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded p-1 text-[#E9D8C6] lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/dashboard"
              ? pathname === "/dashboard"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-[#7A4A3A] text-[#F7F2EC] shadow-sm"
                  : "text-[#E9D8C6]/85 hover:bg-[#7A4A3A]/50 hover:text-[#F7F2EC]"
              )}
            >
              <item.icon className="h-4 w-4 shrink-0 text-[#B98B6A]" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-[#7A4A3A]/60 p-4">
        {supplierSlug && (
          <Link
            href={`/s/${supplierSlug}`}
            target="_blank"
            className="flex items-center justify-between rounded-lg border border-[#B98B6A]/50 bg-[#7A4A3A]/40 px-3 py-2 text-xs font-medium text-[#F7F2EC] hover:bg-[#7A4A3A]"
          >
            <span>Open Customer Chatbot</span>
            <ExternalLink className="h-3.5 w-3.5 text-[#B98B6A]" />
          </Link>
        )}
        <div className="truncate text-xs text-[#E9D8C6]/75">{userEmail}</div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleLogout}
          className="w-full border-[#B98B6A] bg-transparent text-[#F7F2EC] hover:bg-[#7A4A3A]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F2EC]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{SidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">{SidebarContent}</div>
          <div
            className="flex-1 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-[#D9C3AE] bg-[#F7F2EC] px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-[#B98B6A] p-2 text-[#4B2E2A] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h2 className="text-sm font-semibold text-[#4B2E2A]">{supplierName}</h2>
              <p className="text-xs text-[#7A4A3A]">Isolated Supplier Workspace</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {supplierSlug && (
              <Link href={`/s/${supplierSlug}`}>
                <Button variant="secondary" size="sm">
                  Customer Portal
                </Button>
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
