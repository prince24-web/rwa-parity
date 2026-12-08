"use client";

import { useEffect, useState } from "react";
import {
  X,
  Copy,
  Check,
  ExternalLink,
  AlertTriangle,
  Info,
  Layers,
  Activity,
  ArrowRightLeft,
} from "lucide-react";
import type {
  AssetDislocationDetail,
  ParityBoardAsset,
} from "@/lib/rwa-engine";
import type { TrueNetEdgeAnalysis } from "@/lib/solana-execution";
import {
  formatBps,
  formatCompactUsd,
  formatPct,
  formatRelativeTime,
  formatUsd,
  shortenAddress,
} from "@/lib/format";
import { TokenAvatar } from "./TokenAvatar";
import { SpreadChart } from "./SpreadChart";
import { ExecutionSimulator } from "./ExecutionSimulator";

interface DislocationDrawerProps {
  rwaId: string | null;
  previewAsset: ParityBoardAsset | null;
  availablePaperUsdc: number;
  onClose: () => void;
  onOpenPaperTrade: (
    asset: ParityBoardAsset,
    issuerName: string,
    analysis: TrueNetEdgeAnalysis
  ) => { error?: string };
  onViewPortfolio: () => void;
}

export function DislocationDrawer({
  rwaId,
  previewAsset,
  availablePaperUsdc,
  onClose,
  onOpenPaperTrade,
  onViewPortfolio,
}: DislocationDrawerProps) {
  const [selectedMint, setSelectedMint] = useState<string | null>(null);
  const [detail, setDetail] = useState<AssetDislocationDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedMint, setCopiedMint] = useState(false);

  // Reset issuer mint override when switching assets
  useEffect(() => {
    setSelectedMint(null);
    setDetail(null);
    setError(null);
  }, [rwaId]);

  // Fetch full dislocation detail from /api/parity/[id]
  useEffect(() => {
    if (!rwaId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const qs = selectedMint ? `?mint=${encodeURIComponent(selectedMint)}` : "";
    fetch(`/api/parity/${encodeURIComponent(rwaId)}${qs}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error?.message || "Failed to load dislocation data");
        }
        setDetail(json as AssetDislocationDetail);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unexpected error");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [rwaId, selectedMint]);

  // Close on Escape
  useEffect(() => {
    if (!rwaId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rwaId, onClose]);

  if (!rwaId) return null;

  const asset = detail?.asset ?? previewAsset;
  const activeIssuer =
    asset?.solanaIssuers.find(
      (i) => i.solanaMint === (detail?.selectedMint ?? selectedMint)
    ) ?? asset?.primarySolana;

  const activeDexPrice = activeIssuer?.dexPriceUsd ?? asset?.dexPriceUsd ?? 0;
  const activeSpreadBps = activeIssuer?.spreadBps ?? asset?.spreadBps ?? 0;
  const activeSpreadPct = activeIssuer?.spreadPct ?? asset?.spreadPct ?? 0;
  const direction =
    activeSpreadBps >= 10
      ? "premium"
      : activeSpreadBps <= -10
        ? "discount"
        : "parity";

  const spreadBadgeClass =
    direction === "premium"
      ? "bg-[#FF6B6B]/12 text-[#FF6B6B]"
      : direction === "discount"
        ? "bg-[#2EC971]/12 text-[#2EC971]"
        : "bg-white/[0.06] text-[#9B9BA6]";

  const zScore = detail?.spreadStats.zScore ?? null;
  const zBadge =
    zScore === null
      ? { label: "N/A", cls: "bg-white/[0.06] text-[#9B9BA6]" }
      : Math.abs(zScore) >= 2
        ? { label: "Outlier", cls: "bg-[#FF6B6B]/12 text-[#FF6B6B]" }
        : Math.abs(zScore) >= 1
          ? { label: "Elevated", cls: "bg-[#F5B74C]/12 text-[#F5B74C]" }
          : { label: "Normal", cls: "bg-[#2EC971]/12 text-[#2EC971]" };

  const handleCopyMint = async () => {
    if (!activeIssuer?.solanaMint) return;
    try {
      await navigator.clipboard.writeText(activeIssuer.solanaMint);
      setCopiedMint(true);
      setTimeout(() => setCopiedMint(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS context
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Matte Backdrop */}
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
        onClick={onClose}
      />

      {/* Slide-Over Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-3xl flex-col bg-[#161619] border-l border-white/[0.08] shadow-2xl">
        {/* Sticky Drawer Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <TokenAvatar
              src={asset?.image}
              symbol={asset?.symbol ?? rwaId}
              size="lg"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-base font-semibold text-[#F5F5F7]">
                  {asset?.name ?? rwaId}
                </h2>
                {asset && (
                  <span className="rounded-md bg-[#252529] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[#9B9BA6]">
                    {asset.assetType}
                  </span>
                )}
              </div>
              {activeIssuer && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#9B9BA6]">
                  <span className="font-mono font-medium text-[#D5D5DE]">
                    {activeIssuer.symbol}
                  </span>
                  <span className="text-[#6B6B76]">·</span>
                  <span>{activeIssuer.issuer}</span>
                  <span className="text-[#6B6B76]">·</span>
                  <button
                    type="button"
                    onClick={handleCopyMint}
                    className="inline-flex items-center gap-1 rounded-md bg-[#252529] px-1.5 py-0.5 font-mono text-[11px] text-[#9B9BA6] hover:text-[#F5F5F7] transition-colors cursor-pointer"
                    title="Copy Solana SPL mint address"
                  >
                    {shortenAddress(activeIssuer.solanaMint, 4)}
                    {copiedMint ? (
                      <Check className="h-3 w-3 text-[#2EC971]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                  <a
                    href={`https://solscan.io/token/${activeIssuer.solanaMint}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-[11px] text-[#AB9FF2] hover:underline"
                  >
                    Solscan
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#252529] text-[#9B9BA6] hover:bg-[#2F2F36] hover:text-[#F5F5F7] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Price & Spread 3-Up */}
          {asset && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4">
                <div className="text-[11px] font-medium text-[#9B9BA6]">
                  Solana DEX Price
                </div>
                <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#F5F5F7]">
                  {formatUsd(activeDexPrice)}
                </div>
                <div className="mt-1 text-[11px] text-[#6B6B76]">
                  {activeIssuer?.topDex ?? "Solana DEX"} ·{" "}
                  {formatCompactUsd(activeIssuer?.totalLiquidityUsd)} TVL
                </div>
              </div>

              <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4">
                <div className="text-[11px] font-medium text-[#9B9BA6]">
                  Global RWA Reference
                </div>
                <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#D5D5DE]">
                  {formatUsd(asset.referencePriceUsd)}
                </div>
                <div className="mt-1 font-mono text-[11px] tabular-nums text-[#6B6B76]">
                  24h {formatPct(asset.priceChange24hPct, 2)} · MCap{" "}
                  {formatCompactUsd(asset.marketCapUsd)}
                </div>
              </div>

              <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4">
                <div className="flex items-center justify-between text-[11px] font-medium text-[#9B9BA6]">
                  <span>Live Parity Spread</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${spreadBadgeClass}`}
                  >
                    {direction}
                  </span>
                </div>
                <div
                  className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                    direction === "premium"
                      ? "text-[#FF6B6B]"
                      : direction === "discount"
                        ? "text-[#2EC971]"
                        : "text-[#F5F5F7]"
                  }`}
                >
                  {formatBps(activeSpreadBps)}
                </div>
                <div className="mt-1 font-mono text-[11px] tabular-nums text-[#6B6B76]">
                  {formatPct(activeSpreadPct, 2)} vs. global ref
                </div>
              </div>
            </div>
          )}

          {/* Cross-Issuer Solana Switcher */}
          {asset && asset.solanaIssuers.length > 1 && (
            <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F5F5F7]">
                  <Layers className="h-3.5 w-3.5 text-[#AB9FF2]" />
                  Cross-Issuer Parity on Solana
                </div>
                <span className="text-[11px] text-[#6B6B76]">
                  Select issuer to compare pools &amp; spreads
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {asset.solanaIssuers.map((iss) => {
                  const isCurrent =
                    iss.solanaMint === activeIssuer?.solanaMint;
                  const issSpreadColor =
                    (iss.spreadBps ?? 0) >= 10
                      ? "text-[#FF6B6B]"
                      : (iss.spreadBps ?? 0) <= -10
                        ? "text-[#2EC971]"
                        : "text-[#9B9BA6]";

                  return (
                    <button
                      key={iss.solanaMint}
                      type="button"
                      onClick={() => setSelectedMint(iss.solanaMint)}
                      className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                        isCurrent
                          ? "bg-[#25252C] border-[#AB9FF2]/60"
                          : "bg-[#161619] border-white/[0.06] hover:bg-[#222227]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F5F5F7] truncate">
                          {iss.issuer}
                        </span>
                        <span className="font-mono text-[11px] text-[#9B9BA6]">
                          {iss.symbol}
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                        <span className="text-xs font-medium text-[#F5F5F7]">
                          {formatUsd(iss.dexPriceUsd)}
                        </span>
                        <span className={`text-xs font-semibold ${issSpreadColor}`}>
                          {formatBps(iss.spreadBps)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between font-mono text-[10px] tabular-nums text-[#6B6B76]">
                        <span>TVL {formatCompactUsd(iss.totalLiquidityUsd)}</span>
                        {iss.totalLiquidityUsd < 10_000 && (
                          <span className="rounded bg-[#F5B74C]/12 px-1.5 py-0.5 font-sans text-[9px] font-medium text-[#F5B74C]">
                            Thin
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="rounded-2xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/25 p-4 text-xs text-[#FF6B6B]">
              {error}
            </div>
          )}

          {/* Loading Skeleton for deep analytics */}
          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-2xl bg-[#1C1C1F] border border-white/[0.06]"
                  />
                ))}
              </div>
              <div className="h-[310px] rounded-2xl bg-[#1C1C1F] border border-white/[0.06]" />
              <div className="h-44 rounded-2xl bg-[#1C1C1F] border border-white/[0.06]" />
            </div>
          ) : (
            detail && (
              <>
                {/* 4-Card Statistical Edge Strip */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-3.5">
                    <div className="flex items-center justify-between text-[11px] text-[#9B9BA6]">
                      <span>7d Z-Score</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${zBadge.cls}`}
                      >
                        {zBadge.label}
                      </span>
                    </div>
                    <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-[#F5F5F7]">
                      {zScore !== null
                        ? `${zScore > 0 ? "+" : ""}${zScore.toFixed(2)}σ`
                        : "—"}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#6B6B76]">
                      σ = {detail.spreadStats.stdDevBps.toFixed(1)} bps
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-3.5">
                    <div className="text-[11px] text-[#9B9BA6]">
                      24h Reversion
                    </div>
                    <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-[#2EC971]">
                      {detail.spreadStats.reversionRatePct !== null
                        ? `${detail.spreadStats.reversionRatePct}%`
                        : "—"}
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#6B6B76] tabular-nums">
                      {detail.spreadStats.excursionCount > 0
                        ? `${detail.spreadStats.excursionCount} moves ≥40 bps`
                        : "Tight 7d range"}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-3.5">
                    <div className="text-[11px] text-[#9B9BA6]">
                      7d Spread Range
                    </div>
                    <div className="mt-2 font-mono text-sm font-semibold tabular-nums text-[#F5F5F7]">
                      {detail.spreadStats.minBps.toFixed(0)} to{" "}
                      {detail.spreadStats.maxBps > 0 ? "+" : ""}
                      {detail.spreadStats.maxBps.toFixed(0)}
                    </div>
                    <div className="mt-1 font-mono text-[10px] tabular-nums text-[#6B6B76]">
                      avg {formatBps(detail.spreadStats.meanBps)}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-3.5">
                    <div className="text-[11px] text-[#9B9BA6]">
                      Liquidity Health
                    </div>
                    <div className="mt-2 flex items-baseline gap-1 font-mono tabular-nums">
                      <span className="text-lg font-semibold text-[#F5F5F7]">
                        {detail.asset.liquidityScore}
                      </span>
                      <span className="text-xs text-[#6B6B76]">/ 100</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-[#AB9FF2]"
                        style={{
                          width: `${Math.max(6, detail.asset.liquidityScore)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Risk Flags */}
                {detail.asset.riskFlags.length > 0 && (
                  <div className="space-y-2">
                    {detail.asset.riskFlags.map((flag, i) => (
                      <div
                        key={`${flag.code}-${i}`}
                        className={`flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-xs border ${
                          flag.severity === "danger"
                            ? "bg-[#FF6B6B]/8 border-[#FF6B6B]/20 text-[#FF9B9B]"
                            : flag.severity === "warning"
                              ? "bg-[#F5B74C]/8 border-[#F5B74C]/20 text-[#F7CA79]"
                              : "bg-[#1C1C1F] border-white/[0.06] text-[#9B9BA6]"
                        }`}
                      >
                        {flag.severity === "info" ? (
                          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#AB9FF2]" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        )}
                        <div>
                          <span className="font-semibold text-[#F5F5F7]">
                            {flag.label}:
                          </span>{" "}
                          {flag.detail}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Interactive Recharts Chart */}
                <SpreadChart
                  series={detail.spreadSeries}
                  meanBps={detail.spreadStats.meanBps}
                  symbol={activeIssuer?.symbol ?? detail.asset.symbol}
                />

                {/* Phase 3: True Net Edge & Solana Mainnet Execution Simulator */}
                {activeIssuer && (
                  <ExecutionSimulator
                    asset={detail.asset}
                    issuer={activeIssuer}
                    availablePaperUsdc={availablePaperUsdc}
                    onOpenPaperTrade={(analysis) =>
                      onOpenPaperTrade(detail.asset, activeIssuer.issuer, analysis)
                    }
                    onViewPortfolio={onViewPortfolio}
                  />
                )}

                {/* Solana DEX Pools Breakdown */}
                <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] overflow-hidden">
                  <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F5F7]">
                      <ArrowRightLeft className="h-3.5 w-3.5 text-[#AB9FF2]" />
                      Solana DEX Pools ({detail.pools.length})
                    </div>
                    <span className="text-[11px] text-[#6B6B76]">
                      Sorted by 24h volume &amp; liquidity
                    </span>
                  </div>

                  {detail.pools.length === 0 ? (
                    <div className="p-5 text-xs text-[#9B9BA6]">
                      No active Solana DEX pools returned for this mint.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.04]">
                      {detail.pools.map((pool) => {
                        const totalTx = pool.txns24hBuys + pool.txns24hSells;
                        const buyPct =
                          totalTx > 0
                            ? Math.round((pool.txns24hBuys / totalTx) * 100)
                            : 50;
                        const poolSpreadColor =
                          pool.spreadBps >= 10
                            ? "text-[#FF6B6B]"
                            : pool.spreadBps <= -10
                              ? "text-[#2EC971]"
                              : "text-[#9B9BA6]";

                        return (
                          <div
                            key={pool.address}
                            className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between hover:bg-white/[0.02]"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-[#F5F5F7] truncate">
                                  {pool.name}
                                </span>
                                <span className="rounded-md bg-[#252529] px-1.5 py-0.5 text-[10px] font-medium text-[#9B9BA6]">
                                  {pool.dex}
                                </span>
                                <a
                                  href={`https://solscan.io/account/${pool.address}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[#6B6B76] hover:text-[#AB9FF2]"
                                  title="View pool on Solscan"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                              <div className="mt-1.5 flex items-center gap-2 text-[10px] text-[#6B6B76] font-mono tabular-nums">
                                <span className="text-[#2EC971]">
                                  {pool.txns24hBuys}B
                                </span>
                                <div className="h-1 w-20 overflow-hidden rounded-full bg-[#FF6B6B]/40">
                                  <div
                                    className="h-full bg-[#2EC971]"
                                    style={{ width: `${buyPct}%` }}
                                  />
                                </div>
                                <span className="text-[#FF6B6B]">
                                  {pool.txns24hSells}S
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-5 font-mono text-xs tabular-nums">
                              <div className="text-right">
                                <div className="font-medium text-[#F5F5F7]">
                                  {formatUsd(pool.tokenPriceUsd)}
                                </div>
                                <div className={`text-[11px] ${poolSpreadColor}`}>
                                  {formatBps(pool.spreadBps)}
                                </div>
                              </div>
                              <div className="text-right min-w-[78px]">
                                <div className="text-[#F5F5F7]">
                                  {formatCompactUsd(pool.reserveUsd)}
                                </div>
                                <div className="text-[11px] text-[#6B6B76]">
                                  {formatCompactUsd(pool.volume24hUsd)} vol
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Live Onchain Swaps Tape */}
                <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] overflow-hidden">
                  <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F5F7]">
                      <Activity className="h-3.5 w-3.5 text-[#AB9FF2]" />
                      Recent Onchain Swaps ({detail.recentTrades.length})
                    </div>
                    <span className="text-[11px] text-[#6B6B76]">
                      Primary pool live tape
                    </span>
                  </div>

                  {detail.recentTrades.length === 0 ? (
                    <div className="p-5 text-xs text-[#9B9BA6]">
                      No recent swaps returned for the primary pool.
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.04]">
                      {detail.recentTrades.map((trade) => {
                        const isBuy = trade.kind.toLowerCase() === "buy";
                        return (
                          <div
                            key={trade.id}
                            className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-white/[0.02]"
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`w-11 text-center rounded-md py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                  isBuy
                                    ? "bg-[#2EC971]/12 text-[#2EC971]"
                                    : "bg-[#FF6B6B]/12 text-[#FF6B6B]"
                                }`}
                              >
                                {isBuy ? "Buy" : "Sell"}
                              </span>
                              <span className="font-mono font-medium tabular-nums text-[#F5F5F7]">
                                {formatUsd(trade.volumeUsd)}
                              </span>
                              {trade.isAnomalous && (
                                <span className="rounded bg-[#F5B74C]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#F5B74C]">
                                  Anomaly
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-4 font-mono tabular-nums text-[11px]">
                              <span className="text-[#D5D5DE]">
                                @ {formatUsd(trade.priceUsd)}
                              </span>
                              <span className="w-14 text-right text-[#6B6B76]">
                                {formatRelativeTime(trade.timestamp)}
                              </span>
                              <a
                                href={`https://solscan.io/tx/${trade.txHash}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#6B6B76] hover:text-[#AB9FF2]"
                                title="Inspect transaction on Solscan"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )
          )}
        </div>
      </aside>
    </div>
  );
}
