"use client";

import { useEffect, useState } from "react";
import { Save, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";

interface MembershipRow {
  id: string;
  role: string;
  user: { id: string; name: string; email: string };
}

interface AuditLogRow {
  id: string;
  action: string;
  resourceType: string;
  createdAt: string;
  actor: { name: string; email: string } | null;
}

export default function BusinessSettingsPage() {
  const [form, setForm] = useState({
    businessName: "",
    ownerName: "",
    contactEmail: "",
    contactPhone: "",
    description: "",
    websiteUrl: "",
    addressLine1: "",
    city: "",
    country: "",
    postalCode: "",
  });
  const [memberships, setMemberships] = useState<MembershipRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [staffForm, setStaffForm] = useState({ name: "", email: "", password: "", role: "SUPPLIER_STAFF" });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function loadAll() {
    const [bRes, aRes] = await Promise.all([
      fetch("/api/supplier/business"),
      fetch("/api/supplier/audit-logs"),
    ]);
    const bData = await bRes.json();
    const aData = await aRes.json();
    if (bData.supplier) {
      setForm({
        businessName: bData.supplier.businessName || "",
        ownerName: bData.supplier.ownerName || "",
        contactEmail: bData.supplier.contactEmail || "",
        contactPhone: bData.supplier.contactPhone || "",
        description: bData.supplier.description || "",
        websiteUrl: bData.supplier.websiteUrl || "",
        addressLine1: bData.supplier.addressLine1 || "",
        city: bData.supplier.city || "",
        country: bData.supplier.country || "",
        postalCode: bData.supplier.postalCode || "",
      });
    }
    setMemberships(bData.memberships || []);
    setAuditLogs(aData.logs || []);
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function saveBusiness(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/supplier/business", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Update failed");
      return;
    }
    setMsg("Business profile updated.");
    await loadAll();
  }

  async function addStaff(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/supplier/business", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(staffForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Failed to add staff member");
      return;
    }
    setStaffForm({ name: "", email: "", password: "", role: "SUPPLIER_STAFF" });
    setMsg("Supplier team member added.");
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#4B2E2A]">Business Settings &amp; Security</h1>
        <p className="text-sm text-[#7A4A3A]">
          Manage your supplier profile, team memberships, and tenant audit logs.
        </p>
      </div>

      {err && <div className="rounded-lg bg-[#8F2D22]/10 p-3 text-sm text-[#8F2D22]">{err}</div>}
      {msg && <div className="rounded-lg bg-[#5D7A4A]/10 p-3 text-sm text-[#3B522D]">{msg}</div>}

      <Card>
        <CardHeader>
          <CardTitle>Supplier Business Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveBusiness} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Business Name</Label>
              <Input value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} required />
            </div>
            <div className="space-y-1.5">
              <Label>Owner Name</Label>
              <Input value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} required />
            </div>
            <div className="space-y-1.5">
              <Label>Contact Email</Label>
              <Input type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} required />
            </div>
            <div className="space-y-1.5">
              <Label>Phone</Label>
              <Input value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Website URL</Label>
              <Input value={form.websiteUrl} onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>City</Label>
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit">
                <Save className="h-4 w-4" /> Save Business Profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="bg-[#F7F2EC]">
          <CardHeader>
            <CardTitle className="text-base">Team Memberships</CardTitle>
            <CardDescription>Scoped strictly to this supplier workspace</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              {memberships.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded border border-[#D9C3AE] bg-[#E9D8C6]/50 px-3 py-2 text-sm">
                  <div>
                    <div className="font-medium">{m.user.name}</div>
                    <div className="text-xs text-[#7A4A3A]">{m.user.email}</div>
                  </div>
                  <Badge>{m.role}</Badge>
                </div>
              ))}
            </div>

            <form onSubmit={addStaff} className="space-y-2 border-t border-[#D9C3AE] pt-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#7A4A3A]">Add Staff User</div>
              <Input placeholder="Full Name" required value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} />
              <Input type="email" placeholder="Staff Email" required value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} />
              <Input type="password" placeholder="Initial Password (min 8 chars)" required value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} />
              <Button type="submit" size="sm" variant="secondary">
                <UserPlus className="h-3.5 w-3.5" /> Add Team Member
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="bg-[#F7F2EC]">
          <CardHeader>
            <CardTitle className="text-base">Tenant Audit Log</CardTitle>
            <CardDescription>Recent security and business actions</CardDescription>
          </CardHeader>
          <CardContent className="max-h-96 space-y-2 overflow-y-auto">
            {auditLogs.map((log) => (
              <div key={log.id} className="rounded border border-[#D9C3AE] bg-[#E9D8C6]/40 px-3 py-2 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span>{log.action}</span>
                  <span className="text-[#7A4A3A]">{new Date(log.createdAt).toLocaleString()}</span>
                </div>
                <div className="text-[#7A4A3A]">
                  {log.resourceType} &bull; {log.actor?.email ?? "System"}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
