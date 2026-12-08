"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ExternalLink, RefreshCw, X } from "lucide-react";
import type { ParityBoardAsset, ParityBoardResponse } from "@/lib/rwa-engine";
import type { TrueNetEdgeAnalysis } from "@/lib/solana-execution";
import {
  closePaperPosition,
  createInitialPortfolio,
  loadPaperPortfolio,
  openPaperPosition,
  resetPaperPortfolio,
  type PaperPortfolioState,
} from "@/lib/paper-portfolio";
import { TopBar } from "./TopBar";
import { SummaryStrip } from "./SummaryStrip";
import {
  ParityTable,
  type CategoryFilter,
  type SortOption,
} from "./ParityTable";
import { DislocationDrawer } from "./DislocationDrawer";
import { PortfolioDrawer } from "./PortfolioDrawer";

export function ParityTerminal() {
  const searchParams = useSearchParams();
  const initialAsset = searchParams.get("asset");

  const [board, setBoard] = useState<ParityBoardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [category, setCategory] = useState<CategoryFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("spread");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRwaId, setSelectedRwaId] = useState<string | null>(
    initialAsset
  );

  // Paper Trading Desk & Onchain Wallet Drawer
  const [portfolio, setPortfolio] = useState<PaperPortfolioState>(
    createInitialPortfolio
  );
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  const [portfolioTab, setPortfolioTab] = useState<"paper" | "wallet">("paper");

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Hydrate persisted paper portfolio from localStorage on client mount
  useEffect(() => {
    setPortfolio(loadPaperPortfolio());
  }, []);

  const fetchBoard = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await fetch("/api/parity", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to load Parity Board");
      }
      setBoard(json as ParityBoardResponse);
      setError(null);
    } catch (err) {
      const raw = err instanceof Error ? err.message : "";
      setError(
        raw === "Failed to fetch" || !raw
          ? "Live sync interrupted — showing cached data"
          : raw
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Auto-dismiss transient background sync toasts after 6s when board data is already visible
  useEffect(() => {
    if (!error || !board) return;
    const timer = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(timer);
  }, [error, board]);

  useEffect(() => {
    fetchBoard(false);
    const interval = setInterval(() => fetchBoard(false), 60_000);
    return () => clearInterval(interval);
  }, [fetchBoard]);

  // Sync ?asset= query param cleanly without full page reload
  const handleSelectAsset = useCallback((rwaId: string | null) => {
    setSelectedRwaId(rwaId);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (rwaId) url.searchParams.set("asset", rwaId);
      else url.searchParams.delete("asset");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const handleOpenPaperTrade = useCallback(
    (
      asset: ParityBoardAsset,
      issuerName: string,
      analysis: TrueNetEdgeAnalysis
    ): { error?: string } => {
      const quantityTokens =
        analysis.side === "buy"
          ? analysis.outputTokenAmount
          : analysis.effectivePriceUsd > 0
            ? analysis.tradeSizeUsd / analysis.effectivePriceUsd
            : 0;

      const { next, error: openErr } = openPaperPosition(portfolio, {
        rwaId: asset.rwaId,
        symbol: asset.symbol,
        tokenSymbol: analysis.tokenSymbol,
        issuer: issuerName,
        mint: analysis.tokenMint,
        side: analysis.side,
        notionalUsd: analysis.tradeSizeUsd,
        quantityTokens,
        entryEffectivePriceUsd: analysis.effectivePriceUsd,
        entryReferencePriceUsd: analysis.referencePriceUsd,
        entrySpreadBps: analysis.grossSpreadBps,
        entryNetEdgeBps: analysis.netEdgeBps,
        feePaidUsd: analysis.poolFeeUsd + analysis.networkFeeUsd,
        quoteSource: analysis.quoteSource,
      });

      if (openErr) return { error: openErr };
      setPortfolio(next);
      return {};
    },
    [portfolio]
  );

  const handleClosePaperPosition = useCallback(
    (positionId: string) => {
      setPortfolio((prev) =>
        closePaperPosition(prev, positionId, board?.assets ?? [])
      );
    },
    [board?.assets]
  );

  const handleResetPaper = useCallback(() => {
    setPortfolio(resetPaperPortfolio());
  }, []);

  // Keyboard shortcut: "/" focuses search when drawers are closed
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !selectedRwaId &&
        !portfolioOpen &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedRwaId, portfolioOpen]);

  const previewAsset =
    board?.assets.find((a) => a.rwaId === selectedRwaId) ?? null;
  const openPaperCount = portfolio.positions.filter(
    (p) => p.status === "open"
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#121214] text-[#F5F5F7]">
      <TopBar
        marketClock={board?.marketClock ?? null}
        fetchedAt={board?.meta.fetchedAt ?? null}
        refreshing={refreshing}
        openPaperCount={openPaperCount}
        onRefresh={() => fetchBoard(true)}
        onOpenPortfolio={(tab) => {
          setPortfolioTab(tab);
          setPortfolioOpen(true);
        }}
      />

      <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 space-y-5">
        {/* Compact Terminal Title Row (no bloated hero) */}
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#F5F5F7]">
              Solana RWA Parity Board
            </h1>
            <p className="text-xs text-[#9B9BA6]">
              Live Solana DEX prices vs. global tokenized RWA reference prices
              across stocks, ETFs, and commodities. Click any asset to inspect
              7d Z-scores, router net edge, and mainnet dry-runs.
            </p>
          </div>
          {board?.marketClock && (
            <div className="shrink-0 whitespace-nowrap text-[11px] text-[#6B6B76] font-mono tabular-nums">
              {board.marketClock.nextEventLabel}
            </div>
          )}
        </div>

        {/* 4-Card Summary Strip */}
        <SummaryStrip
          summary={board?.summary ?? null}
          loading={loading}
          onSelectAsset={(id) => handleSelectAsset(id)}
        />

        {/* Parity Board Table */}
        <ParityTable
          assets={board?.assets ?? []}
          loading={loading}
          selectedRwaId={selectedRwaId}
          category={category}
          sortBy={sortBy}
          searchQuery={searchQuery}
          searchInputRef={searchInputRef}
          onCategoryChange={setCategory}
          onSortChange={setSortBy}
          onSearchChange={setSearchQuery}
          onSelectAsset={(id) => handleSelectAsset(id)}
        />
      </main>

      {/* Understated Footer with Mandatory CoinGecko API Attribution */}
      <footer className="mt-10 border-t border-white/[0.06] bg-[#121214]">
        <div className="mx-auto flex max-w-[1360px] flex-col gap-3 px-4 py-6 text-xs text-[#6B6B76] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <div className="text-[#9B9BA6]">
              Parity Spread ={" "}
              <span className="font-mono text-[#D5D5DE]">
                (Solana DEX Price − Global RWA Reference) / Global RWA Reference
              </span>
            </div>
            <div>
              Positive bps indicates a Solana DEX premium; negative bps
              indicates a discount vs. CoinGecko aggregated RWA market data.
            </div>
          </div>

          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 self-start sm:self-center rounded-full bg-[#1C1C1F] border border-white/[0.07] px-3.5 py-2 text-xs font-medium text-[#D5D5DE] transition-colors hover:bg-[#252529] hover:text-[#F5F5F7]"
          >
            <span className="h-2 w-2 rounded-full bg-[#8DC63F]" />
            <span>Powered by CoinGecko API</span>
            <ExternalLink className="h-3 w-3 text-[#6B6B76]" />
          </a>
        </div>
      </footer>

      {/* Slide-Over Dislocation Inspector */}
      <DislocationDrawer
        rwaId={selectedRwaId}
        previewAsset={previewAsset}
        availablePaperUsdc={portfolio.usdcBalance}
        onClose={() => handleSelectAsset(null)}
        onOpenPaperTrade={handleOpenPaperTrade}
        onViewPortfolio={() => {
          handleSelectAsset(null);
          setPortfolioTab("paper");
          setPortfolioOpen(true);
        }}
      />

      {/* Slide-Over Paper Desk & Onchain Wallet Drawer */}
      <PortfolioDrawer
        open={portfolioOpen}
        initialTab={portfolioTab}
        portfolio={portfolio}
        assets={board?.assets ?? []}
        onClose={() => setPortfolioOpen(false)}
        onClosePosition={handleClosePaperPosition}
        onResetPaper={handleResetPaper}
        onSelectAsset={(id) => handleSelectAsset(id)}
      />

      {/* Floating Phantom-Style Toast for Sync Errors (Zero Layout Shift) */}
      {error && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 flex max-w-sm items-center gap-3 rounded-2xl bg-[#1C1C1F] border border-white/[0.1] px-4 py-3 text-xs text-[#E4E4EC] shadow-2xl"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF6B6B]" />
          <span className="min-w-0 flex-1 leading-snug">{error}</span>
          <button
            type="button"
            onClick={() => fetchBoard(true)}
            disabled={refreshing}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#252529] px-2.5 py-1.5 text-[11px] font-medium text-[#F5F5F7] transition-colors hover:bg-[#2F2F36] cursor-pointer"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? "animate-spin text-[#AB9FF2]" : ""}`}
            />
            Retry
          </button>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss notification"
            className="shrink-0 text-[#6B6B76] transition-colors hover:text-[#F5F5F7] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
