"use client";

import { useEffect, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface FaqItem {
  question: string;
  answer: string;
}

export default function ChatbotSettingsPage() {
  const [chatbotName, setChatbotName] = useState("");
  const [chatbotGreeting, setChatbotGreeting] = useState("");
  const [chatbotInstructions, setChatbotInstructions] = useState("");
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [staleAfterHours, setStaleAfterHours] = useState("72");
  const [leadTimeDays, setLeadTimeDays] = useState("1");
  const [deliveryAreas, setDeliveryAreas] = useState("");
  const [loading, setLoading] = useState(true);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/supplier/chatbot-settings")
      .then((r) => r.json())
      .then((data) => {
        const s = data.settings;
        if (s) {
          setChatbotName(s.chatbotName || "");
          setChatbotGreeting(s.chatbotGreeting || "");
          setChatbotInstructions(s.chatbotInstructions || "");
          setFaqs(Array.isArray(s.chatbotFaqs) ? s.chatbotFaqs : []);
          setStaleAfterHours(String(s.purchasingRules?.staleAfterHours ?? 72));
          setLeadTimeDays(String(s.deliveryRules?.leadTimeDays ?? 1));
          setDeliveryAreas(s.deliveryRules?.deliveryAreas ?? "");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg(null);
    const res = await fetch("/api/supplier/chatbot-settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chatbotName,
        chatbotGreeting,
        chatbotInstructions,
        chatbotFaqs: faqs.filter((f) => f.question.trim() && f.answer.trim()),
        purchasingRules: { staleAfterHours: Number(staleAfterHours) || 72 },
        deliveryRules: {
          leadTimeDays: Number(leadTimeDays) || 1,
          deliveryAreas,
        },
      }),
    });
    if (res.ok) {
      setSavedMsg("Chatbot settings and supplier FAQ knowledge chunks saved.");
    }
  }

  if (loading) return <div className="h-48 animate-pulse rounded-xl bg-[#E9D8C6]" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#4B2E2A]">Chatbot Settings</h1>
        <p className="text-sm text-[#7A4A3A]">
          Configure your isolated AI purchasing assistant&apos;s instructions, FAQs, and delivery
          rules.
        </p>
      </div>

      {savedMsg && (
        <div className="rounded-lg border border-[#5D7A4A]/40 bg-[#5D7A4A]/10 p-3 text-sm text-[#3B522D]">
          {savedMsg}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Assistant Identity &amp; Prompt Rules</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Chatbot Display Name</Label>
                <Input value={chatbotName} onChange={(e) => setChatbotName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Inventory Stale Threshold (Hours)</Label>
                <Input
                  type="number"
                  min="1"
                  value={staleAfterHours}
                  onChange={(e) => setStaleAfterHours(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Customer Welcome Greeting</Label>
              <Input
                value={chatbotGreeting}
                onChange={(e) => setChatbotGreeting(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Supplier-Specific AI Instructions</Label>
              <Textarea
                value={chatbotInstructions}
                onChange={(e) => setChatbotInstructions(e.target.value)}
                rows={4}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Standard Delivery Lead Time (Days)</Label>
                <Input
                  type="number"
                  min="0"
                  value={leadTimeDays}
                  onChange={(e) => setLeadTimeDays(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Delivery Regions</Label>
                <Input
                  value={deliveryAreas}
                  onChange={(e) => setDeliveryAreas(e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Supplier FAQs</CardTitle>
              <CardDescription>Indexed exclusively into your tenant KnowledgeChunks.</CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFaqs([...faqs, { question: "", answer: "" }])}
            >
              <Plus className="h-3.5 w-3.5" /> Add FAQ
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {faqs.map((faq, idx) => (
              <div key={idx} className="space-y-2 rounded-lg border border-[#D9C3AE] bg-[#F7F2EC] p-3">
                <div className="flex items-center justify-between gap-2">
                  <Input
                    placeholder="Question"
                    value={faq.question}
                    onChange={(e) => {
                      const next = [...faqs];
                      next[idx] = { ...faq, question: e.target.value };
                      setFaqs(next);
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setFaqs(faqs.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4 text-[#8F2D22]" />
                  </Button>
                </div>
                <Textarea
                  placeholder="Verified answer"
                  value={faq.answer}
                  onChange={(e) => {
                    const next = [...faqs];
                    next[idx] = { ...faq, answer: e.target.value };
                    setFaqs(next);
                  }}
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <Button type="submit" size="lg">
          <Save className="h-4 w-4" /> Save Chatbot Settings
        </Button>
      </form>
    </div>
  );
}
