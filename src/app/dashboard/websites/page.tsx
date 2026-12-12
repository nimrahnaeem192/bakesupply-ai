"use client";

import { useEffect, useState } from "react";
import { Globe, Play, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

interface WebsiteItem {
  id: string;
  url: string;
  domain: string;
  lastMappedAt: string | null;
  lastCrawledAt: string | null;
  _count: { crawlJobs: number; webPages: number };
}

export default function WebsiteSourcesPage() {
  const [websites, setWebsites] = useState<WebsiteItem[]>([]);
  const [urlInput, setUrlInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadWebsites() {
    setLoading(true);
    const res = await fetch("/api/supplier/websites");
    const data = await res.json();
    if (res.ok) setWebsites(data.websites || []);
    setLoading(false);
  }

  useEffect(() => {
    loadWebsites();
  }, []);

  async function handleAddWebsite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const res = await fetch("/api/supplier/websites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: urlInput }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to add website URL.");
      return;
    }
    setUrlInput("");
    setFeedback("Website source validated and saved.");
    await loadWebsites();
  }

  async function handleRunCrawl(websiteId: string, mode: "map" | "crawl") {
    setRunningId(websiteId);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/supplier/crawl-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ websiteId, mode, maxPages: 15, maxDepth: 2 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Crawl job failed.");
      setFeedback(
        `Job completed (${data.job.isMock ? "Mock Adapter — OLOSTEP_API_KEY unset" : "Live Olostep"}): ${data.job.pagesDiscovered} URLs discovered, ${data.job.productsExtracted} products sent to review queue.`
      );
      await loadWebsites();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Crawl execution error");
    } finally {
      setRunningId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#4B2E2A]">Website Sources</h1>
        <p className="text-sm text-[#7A4A3A]">
          Connect your supplier website for Olostep discovery and product catalogue extraction.
          Protected against SSRF and private network access.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[#8F2D22]/40 bg-[#8F2D22]/10 p-3 text-sm text-[#8F2D22]">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {feedback && (
        <div className="rounded-lg border border-[#5D7A4A]/40 bg-[#5D7A4A]/10 p-3 text-sm text-[#3B522D]">
          {feedback}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Add Supplier Website URL</CardTitle>
          <CardDescription>Only public http/https domains are permitted.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddWebsite} className="flex flex-wrap gap-3">
            <div className="min-w-[260px] flex-1">
              <Label htmlFor="website-url" className="sr-only">
                Website URL
              </Label>
              <Input
                id="website-url"
                type="url"
                required
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://yoursupplierdomain.com"
              />
            </div>
            <Button type="submit">Add Website Source</Button>
          </form>
        </CardContent>
      </Card>

      {loading ? (
        <div className="h-32 animate-pulse rounded-xl bg-[#E9D8C6]" />
      ) : websites.length === 0 ? (
        <Card className="bg-[#F7F2EC]">
          <CardContent className="py-10 text-center text-sm text-[#7A4A3A]">
            No website sources connected yet. Add your supplier website above to start Olostep
            extraction.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {websites.map((w) => (
            <Card key={w.id} className="bg-[#F7F2EC]">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Globe className="h-4 w-4 text-[#7A4A3A]" />
                    {w.domain}
                  </CardTitle>
                  <Badge variant="outline">{w._count.webPages} pages</Badge>
                </div>
                <CardDescription className="truncate">{w.url}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-xs text-[#7A4A3A]">
                  Crawl Jobs: {w._count.crawlJobs} &bull; Last Crawled:{" "}
                  {w.lastCrawledAt ? new Date(w.lastCrawledAt).toLocaleString() : "Never"}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => handleRunCrawl(w.id, "crawl")}
                    disabled={runningId === w.id}
                  >
                    <Play className="h-3.5 w-3.5" />
                    {runningId === w.id ? "Crawling..." : "Run Olostep Crawl"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleRunCrawl(w.id, "map")}
                    disabled={runningId === w.id}
                  >
                    Map URLs Only
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
