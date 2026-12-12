"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface CrawlJobRow {
  id: string;
  mode: string;
  status: string;
  isMock: boolean;
  pagesDiscovered: number;
  pagesCrawled: number;
  productsExtracted: number;
  duplicatesSkipped: number;
  invalidCount: number;
  retryCount: number;
  errorMessage: string | null;
  createdAt: string;
  website: { domain: string; url: string };
}

interface WebPageRow {
  id: string;
  url: string;
  title: string | null;
  httpStatus: number | null;
  crawlStatus: string;
  extractedAt: string | null;
}

export default function CrawlJobsPage() {
  const [mode, setMode] = useState<string>("MOCK_ADAPTER");
  const [jobs, setJobs] = useState<CrawlJobRow[]>([]);
  const [pages, setPages] = useState<WebPageRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/supplier/crawl-jobs")
      .then((r) => r.json())
      .then((data) => {
        setMode(data.olostepMode || "MOCK_ADAPTER");
        setJobs(data.jobs || []);
        setPages(data.pages || []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#4B2E2A]">Olostep Crawl Jobs</h1>
          <p className="text-sm text-[#7A4A3A]">
            Track website discovery, extraction counts, duplicates, and crawled page metadata.
          </p>
        </div>
        <Badge variant={mode === "LIVE" ? "success" : "warning"}>
          Olostep Integration: {mode === "LIVE" ? "Live API Key Active" : "Mock Adapter (No OLOSTEP_API_KEY)"}
        </Badge>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl bg-[#E9D8C6]" />
      ) : (
        <>
          <Card className="bg-[#F7F2EC]">
            <CardHeader>
              <CardTitle>Job Execution History</CardTitle>
              <CardDescription>
                Extracted products enter Product Catalogue as PENDING REVIEW until you approve them.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {jobs.length === 0 ? (
                <p className="text-sm text-[#7A4A3A]">No crawl jobs executed yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Website</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Pages</TableHead>
                      <TableHead>Extracted / Dup / Invalid</TableHead>
                      <TableHead>Created</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {jobs.map((j) => (
                      <TableRow key={j.id}>
                        <TableCell>
                          <div className="font-medium">{j.website.domain}</div>
                          {j.isMock && <Badge variant="warning">Mock Adapter</Badge>}
                        </TableCell>
                        <TableCell className="uppercase text-xs">{j.mode}</TableCell>
                        <TableCell>
                          <Badge variant={j.status === "COMPLETED" ? "success" : "danger"}>
                            {j.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {j.pagesCrawled} / {j.pagesDiscovered}
                        </TableCell>
                        <TableCell>
                          {j.productsExtracted} / {j.duplicatesSkipped} / {j.invalidCount}
                        </TableCell>
                        <TableCell className="text-xs">
                          {new Date(j.createdAt).toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card className="bg-[#F7F2EC]">
            <CardHeader>
              <CardTitle>Crawled Web Pages ({pages.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {pages.length === 0 ? (
                <p className="text-sm text-[#7A4A3A]">No crawled pages stored yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Page Title</TableHead>
                      <TableHead>Source URL</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Extracted At</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pages.map((pg) => (
                      <TableRow key={pg.id}>
                        <TableCell className="font-medium">{pg.title || "Untitled"}</TableCell>
                        <TableCell className="max-w-xs truncate text-xs">{pg.url}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{pg.crawlStatus}</Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {pg.extractedAt ? new Date(pg.extractedAt).toLocaleString() : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
