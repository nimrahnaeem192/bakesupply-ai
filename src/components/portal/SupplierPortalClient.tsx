"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bot,
  CheckCircle2,
  ChefHat,
  ExternalLink,
  Loader2,
  LogOut,
  MessageSquarePlus,
  Minus,
  Package,
  Plus,
  Send,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/utils";
import type {
  AvailabilityLabel,
  ChatbotProductCard,
  ChatbotStructuredPayload,
} from "@/lib/services/chatbot";

interface PortalSupplier {
  id: string;
  slug: string;
  businessName: string;
  description: string | null;
  logoUrl: string | null;
  city: string | null;
  country: string | null;
  contactEmail: string;
  contactPhone: string | null;
  chatbotName: string;
  chatbotGreeting: string;
  chatbotFaqs: Array<{ question: string; answer: string }>;
  deliveryRules: { leadTimeDays?: number; deliveryAreas?: string; deliveryNotes?: string };
}

interface PortalProduct {
  id: string;
  name: string;
  description: string | null;
  brandName: string | null;
  categoryName: string | null;
  sourceUrl: string | null;
  availabilityStatus: AvailabilityLabel;
  variants: Array<{
    id: string;
    sku: string;
    name: string;
    packSizes: Array<{ id: string; label: string }>;
    publishedPrice: string | null;
    currency: string;
  }>;
}

interface ChatMessageItem {
  id: string;
  role: "CUSTOMER" | "ASSISTANT" | "SYSTEM";
  content: string;
  structuredPayload?: ChatbotStructuredPayload | null;
  createdAt: string;
}

interface ConversationItem {
  id: string;
  title: string;
  lastMessageAt: string;
  messages: ChatMessageItem[];
}

interface EnquiryDraftItem {
  variantId: string;
  packSizeId: string | null;
  sku: string;
  productName: string;
  packLabel: string;
  publishedPrice: number;
  quantityPacks: number;
  availabilityStatus: AvailabilityLabel;
}

function stockBadgeVariant(status: AvailabilityLabel): "success" | "warning" | "danger" | "outline" {
  switch (status) {
    case "VERIFIED_IN_STOCK":
      return "success";
    case "PARTIALLY_AVAILABLE":
    case "INVENTORY_STALE":
      return "warning";
    case "OUT_OF_STOCK":
      return "danger";
    default:
      return "outline";
  }
}

function stockBadgeText(status: AvailabilityLabel): string {
  switch (status) {
    case "VERIFIED_IN_STOCK":
      return "Verified In Stock";
    case "PARTIALLY_AVAILABLE":
      return "Partially Available";
    case "OUT_OF_STOCK":
      return "Out of Stock";
    case "INVENTORY_STALE":
      return "Inventory Stale";
    default:
      return "Stock Unverified (Listed)";
  }
}

export function SupplierPortalClient({
  slug,
  initialAuthMode = "login",
}: {
  slug: string;
  initialAuthMode?: "login" | "register";
}) {
  const [supplier, setSupplier] = useState<PortalSupplier | null>(null);
  const [products, setProducts] = useState<PortalProduct[]>([]);
  const [userSession, setUserSession] = useState<{
    email: string;
    name: string;
    role: string;
    authorizedForTenant: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Auth panel inside supplier portal
  const [authMode, setAuthMode] = useState<"login" | "register">(initialAuthMode);
  const [authForm, setAuthForm] = useState({
    email: "",
    password: "",
    bakeryName: "",
    contactName: "",
    phone: "",
    deliveryAddress: "",
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Chat state
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastRecipePrompt, setLastRecipePrompt] = useState<string>("");

  // Enquiry cart state
  const [draftItems, setDraftItems] = useState<EnquiryDraftItem[]>([]);
  const [deliveryReq, setDeliveryReq] = useState("");
  const [enquiryNotes, setEnquiryNotes] = useState("");
  const [customerConfirmed, setCustomerConfirmed] = useState(false);
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);
  const [enquiryBanner, setEnquiryBanner] = useState<string | null>(null);

  // Customer enquiries & orders
  const [myEnquiries, setMyEnquiries] = useState<
    Array<{
      id: string;
      enquiryNumber: string;
      status: string;
      estimatedTotal: string;
      quotedTotal?: string | null;
      quotationNotes?: string | null;
      items?: Array<{ productName: string; quantityPacks: number; availabilityStatus?: string }>;
    }>
  >([]);
  const [myOrders, setMyOrders] = useState<
    Array<{ id: string; orderNumber: string; status: string; estimatedTotal: string; confirmedTotal?: string | null }>
  >([]);
  const [orderConfirmId, setOrderConfirmId] = useState<string | null>(null);

  async function loadPortal() {
    setLoading(true);
    setError(null);
    try {
      const [portalRes, meRes] = await Promise.all([
        fetch(`/api/portal/${slug}`),
        fetch("/api/auth/me"),
      ]);
      const portalJson = await portalRes.json();
      if (!portalRes.ok) throw new Error(portalJson.error || "Supplier portal not found.");
      setSupplier(portalJson.supplier);
      setProducts(portalJson.products || []);

      if (meRes.ok) {
        const meJson = await meRes.json();
        const u = meJson.user;
        const hasCustomer = u?.customerProfiles?.some(
          (c: { supplierId: string }) => c.supplierId === portalJson.supplier.id
        );
        const hasStaff = u?.memberships?.some(
          (m: { supplierId: string }) => m.supplierId === portalJson.supplier.id
        );
        const isAllowed = Boolean(hasCustomer || hasStaff || u?.role === "PLATFORM_ADMIN");
        setUserSession({
          email: u.email,
          name: u.name,
          role: u.role,
          authorizedForTenant: isAllowed,
        });

        if (isAllowed) {
          await loadAuthenticatedPortalData();
        }
      } else {
        setUserSession(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load supplier portal");
    } finally {
      setLoading(false);
    }
  }

  async function loadAuthenticatedPortalData() {
    const [chatRes, enqRes, ordRes] = await Promise.all([
      fetch(`/api/portal/${slug}/chat`),
      fetch(`/api/portal/${slug}/enquiries`),
      fetch(`/api/portal/${slug}/orders`),
    ]);
    if (chatRes.ok) {
      const chatData = await chatRes.json();
      setConversations(chatData.conversations || []);
      const active = chatData.activeConversation;
      if (active) {
        setActiveConversationId(active.id);
        setMessages(active.messages || []);
      }
    }
    if (enqRes.ok) {
      const enqData = await enqRes.json();
      setMyEnquiries(enqData.enquiries || []);
    }
    if (ordRes.ok) {
      const ordData = await ordRes.json();
      setMyOrders(ordData.orders || []);
    }
  }

  useEffect(() => {
    loadPortal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  async function handlePortalAuth(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const endpoint =
        authMode === "login" ? "/api/auth/login" : "/api/auth/register-customer";
      const payload =
        authMode === "login"
          ? { email: authForm.email, password: authForm.password, supplierSlug: slug }
          : {
              supplierSlug: slug,
              bakeryName: authForm.bakeryName,
              contactName: authForm.contactName,
              email: authForm.email,
              password: authForm.password,
              phone: authForm.phone,
              deliveryAddress: authForm.deliveryAddress,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed");
      await loadPortal();
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : "Auth failed");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSendChat(customText?: string, useSampleRecipe = false) {
    const text = (customText ?? chatInput).trim();
    if (!text) return;
    setChatError(null);
    setSendingChat(true);
    setLastRecipePrompt(text);

    const optimisticUserMsg: ChatMessageItem = {
      id: `temp-${Date.now()}`,
      role: "CUSTOMER",
      content: useSampleRecipe ? `${text} (Using disclosed sample recipe)` : text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    if (!customText) setChatInput("");

    try {
      const res = await fetch(`/api/portal/${slug}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeConversationId,
          message: text,
          useSampleRecipe,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chatbot failed to respond.");
      setActiveConversationId(data.conversationId);
      setMessages((prev) => [
        ...prev,
        {
          ...data.message,
          structuredPayload: data.structuredPayload,
        },
      ]);
      const convRes = await fetch(`/api/portal/${slug}/chat?conversationId=${data.conversationId}`);
      if (convRes.ok) {
        const convData = await convRes.json();
        setConversations(convData.conversations || []);
      }
    } catch (e) {
      setChatError(e instanceof Error ? e.message : "Chat error");
    } finally {
      setSendingChat(false);
    }
  }

  function addProductToEnquiry(card: {
    variantId: string;
    packSizeId: string | null;
    sku: string;
    productName: string;
    packLabel: string;
    publishedPrice: string | null;
    availabilityStatus: AvailabilityLabel;
  }, qty = 1) {
    const price = Number(card.publishedPrice || 0);
    setDraftItems((prev) => {
      const existing = prev.find((i) => i.variantId === card.variantId);
      if (existing) {
        return prev.map((i) =>
          i.variantId === card.variantId
            ? { ...i, quantityPacks: i.quantityPacks + qty }
            : i
        );
      }
      return [
        ...prev,
        {
          variantId: card.variantId,
          packSizeId: card.packSizeId,
          sku: card.sku,
          productName: card.productName,
          packLabel: card.packLabel,
          publishedPrice: price,
          quantityPacks: qty,
          availabilityStatus: card.availabilityStatus,
        },
      ];
    });
  }

  async function submitConfirmedEnquiry() {
    if (!customerConfirmed || draftItems.length === 0) return;
    setSubmittingEnquiry(true);
    setEnquiryBanner(null);
    try {
      const res = await fetch(`/api/portal/${slug}/enquiries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeConversationId,
          deliveryRequirements: deliveryReq,
          notes: enquiryNotes,
          customerConfirmed: true,
          items: draftItems.map((d) => ({
            variantId: d.variantId,
            packSizeId: d.packSizeId,
            quantityPacks: d.quantityPacks,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit enquiry");
      setEnquiryBanner(
        `Enquiry ${data.enquiry.enquiryNumber} submitted to ${supplier?.businessName} for review.`
      );
      setDraftItems([]);
      setCustomerConfirmed(false);
      setDeliveryReq("");
      setEnquiryNotes("");
      await loadAuthenticatedPortalData();
    } catch (e) {
      setChatError(e instanceof Error ? e.message : "Enquiry error");
    } finally {
      setSubmittingEnquiry(false);
    }
  }

  async function approveQuotedEnquiry(enquiryId: string) {
    setOrderConfirmId(enquiryId);
    setEnquiryBanner(null);
    try {
      const res = await fetch(`/api/portal/${slug}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enquiryId, customerConfirmed: true, reserveStock: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create order");
      setEnquiryBanner(
        `Order ${data.order.orderNumber} created and sent to ${supplier?.businessName} for confirmation. Stock was reserved only where inventory is verified.`
      );
      await loadAuthenticatedPortalData();
    } catch (e) {
      setChatError(e instanceof Error ? e.message : "Order error");
    } finally {
      setOrderConfirmId(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUserSession(null);
    setConversations([]);
    setMessages([]);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F2EC]">
        <Loader2 className="h-8 w-8 animate-spin text-[#4B2E2A]" />
      </div>
    );
  }

  if (error || !supplier) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F2EC] p-4">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Supplier Workspace Not Found</CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/">
              <Button>Back to BakeSupply AI</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const renderProductCard = (card: ChatbotProductCard) => (
    <div
      key={`${card.variantId}-${card.matchKind}`}
      className="flex flex-col justify-between rounded-lg border border-[#D9C3AE] bg-[#F7F2EC] p-3 text-sm"
    >
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold text-[#4B2E2A]">{card.productName}</div>
            <div className="text-xs text-[#7A4A3A]">
              {card.brandName || "House Brand"} &bull; {card.packLabel}
            </div>
          </div>
          <Badge variant={card.matchKind === "EXACT" ? "default" : "accent"}>
            {card.matchKind === "EXACT" ? "Exact Match" : card.matchKind === "ALTERNATIVE" ? "Alternative" : "Catalogue"}
          </Badge>
        </div>

        {card.description && (
          <p className="line-clamp-2 text-xs text-[#7A4A3A]">{card.description}</p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="font-semibold text-[#4B2E2A]">
            {formatCurrency(card.publishedPrice, card.currency)}
          </span>
          {card.pricePerStandardUnit && card.standardUnit && (
            <span className="text-xs text-[#7A4A3A]">
              ({formatCurrency(card.pricePerStandardUnit, card.currency)} / {card.standardUnit})
            </span>
          )}
          <Badge variant={stockBadgeVariant(card.availabilityStatus)}>
            {stockBadgeText(card.availabilityStatus)}
          </Badge>
        </div>

        {card.sourceUrl && (
          <a
            href={card.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-[#7A4A3A] underline"
          >
            Product Source <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[#E9D8C6] pt-2">
        <span className="font-mono text-[11px] text-[#7A4A3A]">SKU: {card.sku}</span>
        <Button size="sm" variant="secondary" onClick={() => addProductToEnquiry(card, 1)}>
          <Plus className="h-3.5 w-3.5" /> Add to Enquiry
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F2EC] text-[#4B2E2A]">
      {/* Supplier-Branded Header */}
      <header className="border-b border-[#D9C3AE] bg-[#4B2E2A] text-[#F7F2EC]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            {supplier.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={supplier.logoUrl}
                alt={supplier.businessName}
                className="h-10 w-10 rounded-lg border border-[#B98B6A] object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#B98B6A] text-[#4B2E2A]">
                <ChefHat className="h-5 w-5" />
              </div>
            )}
            <div>
              <h1 className="text-lg font-bold">{supplier.businessName}</h1>
              <p className="text-xs text-[#E9D8C6]/85">
                {supplier.chatbotName} &bull; Dedicated Single-Supplier Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            {userSession ? (
              <>
                <span className="text-[#E9D8C6]">Signed in as {userSession.name}</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleLogout}
                  className="border-[#B98B6A] bg-transparent text-[#F7F2EC] hover:bg-[#7A4A3A]"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </Button>
              </>
            ) : (
              <Badge variant="accent">Customer Sign-In Required for Chat</Badge>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <Tabs defaultValue="chatbot" className="space-y-4">
          <TabsList>
            <TabsTrigger value="chatbot">
              <Bot className="mr-1.5 h-4 w-4" /> AI Purchasing Chatbot
            </TabsTrigger>
            <TabsTrigger value="catalogue">
              <Package className="mr-1.5 h-4 w-4" /> Approved Catalogue ({products.length})
            </TabsTrigger>
            <TabsTrigger value="activity">
              <ShoppingBag className="mr-1.5 h-4 w-4" /> My Enquiries &amp; Orders
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: SUPPLIER CHATBOT */}
          <TabsContent value="chatbot">
            {!userSession || !userSession.authorizedForTenant ? (
              <div className="grid gap-6 lg:grid-cols-12">
                <Card className="border-[#B98B6A] lg:col-span-6">
                  <CardHeader>
                    <CardTitle>
                      {authMode === "login"
                        ? `Sign in to ${supplier.businessName}`
                        : `Register Bakery Account with ${supplier.businessName}`}
                    </CardTitle>
                    <CardDescription>
                      Your conversations, enquiries, and orders are strictly isolated to{" "}
                      {supplier.businessName}.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="mb-4 flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={authMode === "login" ? "default" : "outline"}
                        onClick={() => setAuthMode("login")}
                      >
                        Customer Sign In
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={authMode === "register" ? "default" : "outline"}
                        onClick={() => setAuthMode("register")}
                      >
                        New Bakery Registration
                      </Button>
                    </div>

                    {authError && (
                      <div className="mb-3 rounded bg-[#8F2D22]/10 p-2.5 text-xs text-[#8F2D22]">
                        {authError}
                      </div>
                    )}

                    <form onSubmit={handlePortalAuth} className="space-y-3">
                      {authMode === "register" && (
                        <>
                          <div className="space-y-1">
                            <Label>Bakery Name *</Label>
                            <Input
                              required
                              value={authForm.bakeryName}
                              onChange={(e) => setAuthForm({ ...authForm, bakeryName: e.target.value })}
                              placeholder="Sweet Crumb Patisserie"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Contact Name *</Label>
                            <Input
                              required
                              value={authForm.contactName}
                              onChange={(e) => setAuthForm({ ...authForm, contactName: e.target.value })}
                              placeholder="Elena Brooks"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Delivery Address</Label>
                            <Input
                              value={authForm.deliveryAddress}
                              onChange={(e) =>
                                setAuthForm({ ...authForm, deliveryAddress: e.target.value })
                              }
                            />
                          </div>
                        </>
                      )}

                      <div className="space-y-1">
                        <Label>Email *</Label>
                        <Input
                          type="email"
                          required
                          value={authForm.email}
                          onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                          placeholder="buyer@sweetcrumb.demo"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Password *</Label>
                        <Input
                          type="password"
                          required
                          value={authForm.password}
                          onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                        />
                      </div>

                      <Button type="submit" className="w-full" disabled={authLoading}>
                        {authLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                        {authMode === "login"
                          ? `Enter ${supplier.businessName} Portal`
                          : "Create Bakery Customer Account"}
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card className="bg-[#F7F2EC] lg:col-span-6">
                  <CardHeader>
                    <CardTitle>{supplier.businessName} Info &amp; Delivery Rules</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm text-[#7A4A3A]">
                    <p>{supplier.description || "Wholesale bakery ingredient supplier."}</p>
                    <div>
                      <strong>Location:</strong>{" "}
                      {[supplier.city, supplier.country].filter(Boolean).join(", ") || "Regional"}
                    </div>
                    {supplier.deliveryRules?.deliveryAreas && (
                      <div>
                        <strong>Delivery Areas:</strong> {supplier.deliveryRules.deliveryAreas}
                      </div>
                    )}
                    {supplier.deliveryRules?.leadTimeDays !== undefined && (
                      <div>
                        <strong>Lead Time:</strong> {supplier.deliveryRules.leadTimeDays} day(s)
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-12">
                {/* Left Sidebar: Conversation History & Enquiry Builder */}
                <div className="space-y-4 lg:col-span-3">
                  <Card className="bg-[#F7F2EC]">
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-sm">Conversations</CardTitle>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setActiveConversationId(undefined);
                            setMessages([]);
                          }}
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5" /> New
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1.5">
                      {conversations.length === 0 ? (
                        <p className="text-xs text-[#7A4A3A]">Start a new purchasing chat.</p>
                      ) : (
                        conversations.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => {
                              setActiveConversationId(c.id);
                              setMessages(c.messages || []);
                            }}
                            className={`w-full truncate rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                              activeConversationId === c.id
                                ? "bg-[#4B2E2A] text-[#F7F2EC]"
                                : "bg-[#E9D8C6]/60 text-[#4B2E2A] hover:bg-[#E9D8C6]"
                            }`}
                          >
                            {c.title}
                          </button>
                        ))
                      )}
                    </CardContent>
                  </Card>

                  {/* Add-to-Enquiry Cart */}
                  <Card className="border-[#B98B6A]">
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <ShoppingBag className="h-4 w-4 text-[#7A4A3A]" />
                        Enquiry Draft ({draftItems.length})
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs">
                      {enquiryBanner && (
                        <div className="rounded bg-[#5D7A4A]/15 p-2 text-[#3B522D]">
                          {enquiryBanner}
                        </div>
                      )}
                      {draftItems.length === 0 ? (
                        <p className="text-[#7A4A3A]">
                          Use &ldquo;Add to Enquiry&rdquo; on any product card to build an enquiry.
                        </p>
                      ) : (
                        <>
                          <div className="space-y-2">
                            {draftItems.map((item) => (
                              <div
                                key={item.variantId}
                                className="rounded border border-[#D9C3AE] bg-[#F7F2EC] p-2"
                              >
                                <div className="font-semibold text-[#4B2E2A]">{item.productName}</div>
                                <div className="text-[11px] text-[#7A4A3A]">
                                  {item.packLabel} &bull; {formatCurrency(item.publishedPrice)}
                                </div>
                                <div className="mt-1.5 flex items-center justify-between">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDraftItems((prev) =>
                                          prev
                                            .map((p) =>
                                              p.variantId === item.variantId
                                                ? { ...p, quantityPacks: p.quantityPacks - 1 }
                                                : p
                                            )
                                            .filter((p) => p.quantityPacks > 0)
                                        )
                                      }
                                      className="rounded border border-[#B98B6A] p-0.5"
                                    >
                                      <Minus className="h-3 w-3" />
                                    </button>
                                    <span className="font-semibold">{item.quantityPacks}</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDraftItems((prev) =>
                                          prev.map((p) =>
                                            p.variantId === item.variantId
                                              ? { ...p, quantityPacks: p.quantityPacks + 1 }
                                              : p
                                          )
                                        )
                                      }
                                      className="rounded border border-[#B98B6A] p-0.5"
                                    >
                                      <Plus className="h-3 w-3" />
                                    </button>
                                  </div>
                                  <span className="font-semibold">
                                    {formatCurrency(item.publishedPrice * item.quantityPacks)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>

                          <Input
                            placeholder="Delivery notes / target date"
                            value={deliveryReq}
                            onChange={(e) => setDeliveryReq(e.target.value)}
                          />
                          <Input
                            placeholder="Additional notes"
                            value={enquiryNotes}
                            onChange={(e) => setEnquiryNotes(e.target.value)}
                          />
                          <p className="text-[11px] text-[#7A4A3A]">
                            Line totals use published catalogue prices. This is an estimated total, not a
                            final confirmed price.
                          </p>

                          <label className="flex items-start gap-2">
                            <input
                              type="checkbox"
                              checked={customerConfirmed}
                              onChange={(e) => setCustomerConfirmed(e.target.checked)}
                            />
                            <span>
                              I confirm these products, pack quantities, availability notes, delivery
                              details, and estimated prices before submitting this enquiry.
                            </span>
                          </label>

                          <Button
                            size="sm"
                            className="w-full"
                            disabled={!customerConfirmed || submittingEnquiry}
                            onClick={submitConfirmedEnquiry}
                          >
                            {submittingEnquiry ? "Submitting..." : "Submit Confirmed Enquiry"}
                          </Button>
                        </>
                      )}
                    </CardContent>
                  </Card>
                </div>

                {/* Main Chat Panel */}
                <Card className="flex min-h-[600px] flex-col bg-[#F7F2EC] lg:col-span-9">
                  <CardHeader className="border-b border-[#D9C3AE] bg-[#E9D8C6]/60 pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                          <Sparkles className="h-4 w-4 text-[#7A4A3A]" />
                          {supplier.chatbotName}
                        </CardTitle>
                        <CardDescription>{supplier.chatbotGreeting}</CardDescription>
                      </div>
                      <Badge variant="outline">Isolated to {supplier.businessName}</Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="flex flex-1 flex-col justify-between p-4">
                    {/* Suggested Questions */}
                    <div className="mb-3 flex flex-wrap gap-2">
                      {[
                        "I need chocolate for cake coating.",
                        "Which whipping cream products do you sell?",
                        "I need ingredients for 100 chocolate cupcakes.",
                        "Compare whipping cream products",
                      ].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => handleSendChat(q)}
                          className="rounded-full border border-[#B98B6A] bg-[#E9D8C6]/70 px-3 py-1 text-xs font-medium text-[#4B2E2A] hover:bg-[#B98B6A]/40"
                        >
                          {q}
                        </button>
                      ))}
                    </div>

                    {/* Message Stream */}
                    <div className="flex-1 space-y-4 overflow-y-auto py-2 pr-1">
                      {messages.length === 0 && (
                        <div className="rounded-xl border border-dashed border-[#B98B6A] bg-[#E9D8C6]/35 p-6 text-center text-sm text-[#7A4A3A]">
                          Ask about ingredients, pack sizes, verified stock, recipe scaling, or
                          product comparisons within {supplier.businessName}.
                        </div>
                      )}

                      {messages.map((m) => {
                        const payload = m.structuredPayload;
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col ${
                              m.role === "CUSTOMER" ? "items-end" : "items-start"
                            }`}
                          >
                            <div
                              className={`max-w-3xl rounded-xl px-4 py-3 text-sm ${
                                m.role === "CUSTOMER"
                                  ? "bg-[#4B2E2A] text-[#F7F2EC]"
                                  : "border border-[#D9C3AE] bg-[#E9D8C6]/70 text-[#4B2E2A]"
                              }`}
                            >
                              <div className="whitespace-pre-wrap">{m.content}</div>

                              {payload && m.role === "ASSISTANT" && (
                                <div className="mt-3 space-y-4">
                                  {/* Missing Recipe Input Prompt */}
                                  {payload.needsRecipeInput && (
                                    <div className="rounded-lg border border-[#B98B6A] bg-[#F7F2EC] p-3">
                                      <p className="mb-2 text-xs text-[#7A4A3A]">
                                        No recipe was provided. We never invent recipe quantities.
                                        You can paste your recipe below, or try our clearly
                                        disclosed sample recipe:
                                      </p>
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() =>
                                          handleSendChat(
                                            lastRecipePrompt ||
                                              "I need ingredients for 100 chocolate cupcakes.",
                                            true
                                          )
                                        }
                                      >
                                        Use Clearly Disclosed Sample Recipe
                                      </Button>
                                    </div>
                                  )}

                                  {/* Recipe Scaling Breakdown */}
                                  {payload.recipeBreakdown && (
                                    <div className="space-y-2 rounded-lg border border-[#B98B6A] bg-[#F7F2EC] p-3">
                                      {payload.recipeBreakdown.isSampleRecipe && (
                                        <div className="rounded bg-[#B98B6A]/25 p-2 text-xs font-medium text-[#4B2E2A]">
                                          SAMPLE RECIPE DISCLOSURE:{" "}
                                          {payload.recipeBreakdown.sampleDisclosure}
                                        </div>
                                      )}
                                      <div className="text-xs font-semibold">
                                        Scaled from {payload.recipeBreakdown.originalYield} to{" "}
                                        {payload.recipeBreakdown.requestedYield} units
                                      </div>
                                      <Table>
                                        <TableHeader>
                                          <TableRow>
                                            <TableHead>Ingredient</TableHead>
                                            <TableHead>Scaled Req</TableHead>
                                            <TableHead>Supplier Pack</TableHead>
                                            <TableHead>Packs Needed</TableHead>
                                            <TableHead>Expected Excess</TableHead>
                                          </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                          {payload.recipeBreakdown.lines.map((line, i) => (
                                            <TableRow key={i}>
                                              <TableCell className="text-xs font-medium">
                                                {line.ingredientName}
                                              </TableCell>
                                              <TableCell className="text-xs">
                                                {line.scaledRequiredQty} {line.scaledRequiredUnit}
                                              </TableCell>
                                              <TableCell className="text-xs">
                                                {line.matchedProduct
                                                  ? `${line.matchedProduct.productName} (${line.matchedProduct.packLabel})`
                                                  : "No catalogue match"}
                                              </TableCell>
                                              <TableCell className="text-xs font-semibold">
                                                {line.packsRequired !== undefined
                                                  ? `${line.packsRequired} pack(s)`
                                                  : line.conversionStatus}
                                              </TableCell>
                                              <TableCell className="text-xs">
                                                {line.expectedExcessQty !== undefined
                                                  ? `${line.expectedExcessQty} ${line.expectedExcessUnit}`
                                                  : line.note || "—"}
                                              </TableCell>
                                            </TableRow>
                                          ))}
                                        </TableBody>
                                      </Table>
                                    </div>
                                  )}

                                  {/* Exact Matches */}
                                  {payload.exactMatches && payload.exactMatches.length > 0 && (
                                    <div className="space-y-2">
                                      <div className="text-xs font-bold uppercase tracking-wide text-[#4B2E2A]">
                                        Exact Matches ({payload.exactMatches.length})
                                      </div>
                                      <div className="grid gap-3 sm:grid-cols-2">
                                        {payload.exactMatches.map(renderProductCard)}
                                      </div>
                                    </div>
                                  )}

                                  {/* Alternatives (Separated) */}
                                  {payload.alternatives && payload.alternatives.length > 0 && (
                                    <div className="space-y-2">
                                      <div className="text-xs font-bold uppercase tracking-wide text-[#7A4A3A]">
                                        Alternatives (Not Silently Substituted —{" "}
                                        {payload.alternatives.length})
                                      </div>
                                      <div className="grid gap-3 sm:grid-cols-2">
                                        {payload.alternatives.map(renderProductCard)}
                                      </div>
                                    </div>
                                  )}

                                  {/* Product Comparison Table */}
                                  {payload.comparisonRows && payload.comparisonRows.length > 0 && (
                                    <div className="space-y-2">
                                      <div className="text-xs font-bold uppercase tracking-wide text-[#4B2E2A]">
                                        Same-Supplier Product Comparison
                                      </div>
                                      <Table>
                                        <TableHeader>
                                          <TableRow>
                                            <TableHead>Product / Brand</TableHead>
                                            <TableHead>Pack Size</TableHead>
                                            <TableHead>Published Price</TableHead>
                                            <TableHead>Price / Std Unit</TableHead>
                                            <TableHead>Stock Status</TableHead>
                                          </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                          {payload.comparisonRows.map((row) => (
                                            <TableRow key={row.variantId}>
                                              <TableCell className="text-xs">
                                                <div className="font-semibold">{row.productName}</div>
                                                <div className="text-[#7A4A3A]">
                                                  {row.brandName || "House Brand"}
                                                </div>
                                              </TableCell>
                                              <TableCell className="text-xs">{row.packLabel}</TableCell>
                                              <TableCell className="text-xs font-semibold">
                                                {formatCurrency(row.publishedPrice, row.currency)}
                                              </TableCell>
                                              <TableCell className="text-xs">
                                                {row.pricePerStandardUnit && row.standardUnit
                                                  ? `${formatCurrency(row.pricePerStandardUnit)} / ${row.standardUnit}`
                                                  : "Conversion unverified"}
                                              </TableCell>
                                              <TableCell>
                                                <Badge variant={stockBadgeVariant(row.availabilityStatus)}>
                                                  {stockBadgeText(row.availabilityStatus)}
                                                </Badge>
                                              </TableCell>
                                            </TableRow>
                                          ))}
                                        </TableBody>
                                      </Table>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {sendingChat && (
                        <div className="flex items-center gap-2 text-xs text-[#7A4A3A]">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Searching {supplier.businessName}&apos;s approved catalogue &amp; stock...
                        </div>
                      )}
                    </div>

                    {chatError && (
                      <div className="mb-2 rounded bg-[#8F2D22]/10 p-2 text-xs text-[#8F2D22]">
                        {chatError}
                      </div>
                    )}

                    {/* Chat Input Bar */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSendChat();
                      }}
                      className="mt-3 flex gap-2 border-t border-[#D9C3AE] pt-3"
                    >
                      <Input
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder={`Ask ${supplier.businessName}'s AI purchasing assistant...`}
                        disabled={sendingChat}
                      />
                      <Button type="submit" disabled={sendingChat || !chatInput.trim()}>
                        <Send className="h-4 w-4" />
                        Send
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>

          {/* TAB 2: APPROVED CATALOGUE */}
          <TabsContent value="catalogue">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {products.length === 0 ? (
                <Card className="sm:col-span-2 lg:col-span-3">
                  <CardContent className="py-10 text-center text-sm text-[#7A4A3A]">
                    No approved products published by {supplier.businessName} yet.
                  </CardContent>
                </Card>
              ) : (
                products.map((p) => {
                  const v = p.variants[0];
                  return (
                    <Card key={p.id} className="flex flex-col justify-between bg-[#F7F2EC]">
                      <CardHeader>
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-base">{p.name}</CardTitle>
                          <Badge variant={stockBadgeVariant(p.availabilityStatus)}>
                            {stockBadgeText(p.availabilityStatus)}
                          </Badge>
                        </div>
                        <CardDescription>
                          {p.brandName || "House Brand"} &bull; {p.categoryName || "Bakery Supply"}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3 text-sm">
                        <p className="text-xs text-[#7A4A3A]">{p.description}</p>
                        {v && (
                          <div className="flex items-center justify-between border-t border-[#E9D8C6] pt-3">
                            <div>
                              <div className="font-semibold">
                                {formatCurrency(v.publishedPrice, v.currency)}
                              </div>
                              <div className="text-xs text-[#7A4A3A]">
                                {v.packSizes[0]?.label || v.name}
                              </div>
                            </div>
                            <Button
                              size="sm"
                              onClick={() =>
                                addProductToEnquiry({
                                  variantId: v.id,
                                  packSizeId: v.packSizes[0]?.id ?? null,
                                  sku: v.sku,
                                  productName: p.name,
                                  packLabel: v.packSizes[0]?.label ?? v.name,
                                  publishedPrice: v.publishedPrice,
                                  availabilityStatus: p.availabilityStatus,
                                })
                              }
                            >
                              Add to Enquiry
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          </TabsContent>

          {/* TAB 3: CUSTOMER ENQUIRIES & ORDERS */}
          <TabsContent value="activity" className="grid gap-6 lg:grid-cols-2">
            <Card className="bg-[#F7F2EC]">
              <CardHeader>
                <CardTitle className="text-base">My Enquiries with {supplier.businessName}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {enquiryBanner && (
                  <div className="rounded border border-[#B98B6A] bg-[#E9D8C6] px-3 py-2 text-xs text-[#4B2E2A]">
                    {enquiryBanner}
                  </div>
                )}
                {myEnquiries.length === 0 ? (
                  <p className="text-sm text-[#7A4A3A]">No enquiries submitted yet.</p>
                ) : (
                  myEnquiries.map((e) => {
                    const isQuoted = e.status === "QUOTED";
                    const canApprove = isQuoted;
                    return (
                      <div
                        key={e.id}
                        className="space-y-2 rounded border border-[#D9C3AE] bg-[#E9D8C6]/50 px-3 py-2 text-sm"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-mono text-xs font-semibold">{e.enquiryNumber}</div>
                            <div className="text-xs text-[#7A4A3A]">
                              Est: {formatCurrency(e.estimatedTotal)}
                              {e.quotedTotal ? ` · Quoted: ${formatCurrency(e.quotedTotal)}` : ""}
                            </div>
                          </div>
                          <Badge variant="outline">{e.status}</Badge>
                        </div>
                        {e.items && e.items.length > 0 && (
                          <ul className="space-y-1 text-[11px] text-[#7A4A3A]">
                            {e.items.map((item, idx) => (
                              <li key={idx}>
                                {item.productName} × {item.quantityPacks}
                                {item.availabilityStatus ? ` · ${item.availabilityStatus}` : ""}
                              </li>
                            ))}
                          </ul>
                        )}
                        {e.quotationNotes && (
                          <p className="text-[11px] italic text-[#7A4A3A]">Supplier notes: {e.quotationNotes}</p>
                        )}
                        {isQuoted && (
                          <p className="text-[11px] text-[#7A4A3A]">
                            Supplier quotation — not a final confirmed price until the supplier confirms the order.
                          </p>
                        )}
                        {canApprove && (
                          <Button
                            size="sm"
                            disabled={orderConfirmId === e.id}
                            onClick={() => approveQuotedEnquiry(e.id)}
                          >
                            {orderConfirmId === e.id ? "Creating order…" : "Approve quote & create order"}
                          </Button>
                        )}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card className="bg-[#F7F2EC]">
              <CardHeader>
                <CardTitle className="text-base">My Orders with {supplier.businessName}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {myOrders.length === 0 ? (
                  <p className="text-sm text-[#7A4A3A]">No orders placed yet.</p>
                ) : (
                  myOrders.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between rounded border border-[#D9C3AE] bg-[#E9D8C6]/50 px-3 py-2 text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-[#7A4A3A]" />
                        <div>
                          <div className="font-mono text-xs font-semibold">{o.orderNumber}</div>
                          <div className="text-xs text-[#7A4A3A]">
                            Est: {formatCurrency(o.estimatedTotal)}
                          </div>
                        </div>
                      </div>
                      <Badge>{o.status}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
