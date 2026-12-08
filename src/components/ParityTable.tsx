"use client";

import { useMemo, type RefObject } from "react";
import { Search, X, ChevronRight, CheckCircle2 } from "lucide-react";
import type { ParityBoardAsset } from "@/lib/rwa-engine";
import {
  formatBps,
  formatCompactUsd,
  formatPct,
  formatUsd,
} from "@/lib/format";
import { TokenAvatar } from "./TokenAvatar";
import { Sparkline } from "./Sparkline";

export type CategoryFilter = "all" | "stock" | "etf" | "commodity";
export type SortOption = "spread" | "liquidity" | "volume" | "mcap";

interface ParityTableProps {
  assets: ParityBoardAsset[];
  loading: boolean;
  selectedRwaId: string | null;
  category: CategoryFilter;
  sortBy: SortOption;
  searchQuery: string;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onCategoryChange: (c: CategoryFilter) => void;
  onSortChange: (s: SortOption) => void;
  onSearchChange: (q: string) => void;
  onSelectAsset: (rwaId: string) => void;
}

const CATEGORIES: Array<{ id: CategoryFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "stock", label: "Stocks" },
  { id: "etf", label: "ETFs" },
  { id: "commodity", label: "Commodities" },
];

const SORTS: Array<{ id: SortOption; label: string }> = [
  { id: "spread", label: "Widest Spread" },
  { id: "liquidity", label: "Liquidity" },
  { id: "volume", label: "24h Vol" },
  { id: "mcap", label: "Market Cap" },
];

export function ParityTable({
  assets,
  loading,
  selectedRwaId,
  category,
  sortBy,
  searchQuery,
  searchInputRef,
  onCategoryChange,
  onSortChange,
  onSearchChange,
  onSelectAsset,
}: ParityTableProps) {
  const counts = useMemo(() => {
    return {
      all: assets.length,
      stock: assets.filter((a) => a.assetType === "stock").length,
      etf: assets.filter((a) => a.assetType === "etf").length,
      commodity: assets.filter((a) => a.assetType === "commodity").length,
    };
  }, [assets]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = assets.filter((a) => {
      if (category !== "all" && a.assetType !== category) return false;
      if (!q) return true;
      return (
        a.symbol.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.rwaId.toLowerCase().includes(q) ||
        a.solanaIssuers.some(
          (iss) =>
            iss.symbol.toLowerCase().includes(q) ||
            iss.issuer.toLowerCase().includes(q) ||
            iss.solanaMint.toLowerCase().includes(q)
        )
      );
    });

    list = [...list].sort((a, b) => {
      switch (sortBy) {
        case "liquidity":
          return b.totalSolanaLiquidityUsd - a.totalSolanaLiquidityUsd;
        case "volume":
          return b.totalSolanaVolume24hUsd - a.totalSolanaVolume24hUsd;
        case "mcap":
          return b.marketCapUsd - a.marketCapUsd;
        case "spread":
        default:
          return Math.abs(b.spreadBps) - Math.abs(a.spreadBps);
      }
    });

    return list;
  }, [assets, category, searchQuery, sortBy]);

  return (
    <section className="space-y-3">
      {/* Filter & Sort Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Category Segmented Pills */}
        <div className="flex items-center gap-1 rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-1 w-fit max-w-full overflow-x-auto">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onCategoryChange(cat.id)}
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-[#AB9FF2] text-[#121214] font-semibold"
                    : "text-[#9B9BA6] hover:text-[#F5F5F7] hover:bg-white/[0.04]"
                }`}
              >
                <span>{cat.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? "text-[#121214]/75" : "text-[#6B6B76]"
                  }`}
                >
                  {counts[cat.id]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Sort */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B76]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search ticker, issuer, mint..."
              className="w-full rounded-xl bg-[#1C1C1F] border border-white/[0.07] py-2 pl-9 pr-8 text-xs text-[#F5F5F7] placeholder:text-[#6B6B76] focus:border-[#AB9FF2]/60 focus:outline-none transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B6B76] hover:text-[#F5F5F7] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded bg-[#252529] px-1.5 py-0.5 font-mono text-[10px] text-[#6B6B76] sm:inline">
                /
              </kbd>
            )}
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[#1C1C1F] border border-white/[0.06] p-1 overflow-x-auto">
            {SORTS.map((s) => {
              const active = sortBy === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSortChange(s.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? "bg-[#2A2A31] text-[#F5F5F7]"
                      : "text-[#9B9BA6] hover:text-[#F5F5F7]"
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Parity Board Table Card */}
      <div className="overflow-hidden rounded-2xl bg-[#1C1C1F] border border-white/[0.06]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] font-medium uppercase tracking-wider text-[#6B6B76]">
                <th className="py-3 pl-5 pr-3">Asset</th>
                <th className="px-3 py-3 text-right">Solana DEX</th>
                <th className="px-3 py-3 text-right">Reference</th>
                <th className="px-3 py-3 text-right">Parity Spread</th>
                <th className="hidden px-3 py-3 md:table-cell text-center">
                  7d Trend
                </th>
                <th className="hidden px-3 py-3 sm:table-cell text-right">
                  Solana TVL / 24h
                </th>
                <th className="hidden py-3 pl-3 pr-5 xl:table-cell text-right">
                  Status
                </th>
                <th className="w-8 py-3 pr-4" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {loading ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-4 pl-5 pr-3">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-full bg-white/[0.06]" />
                        <div className="space-y-1.5">
                          <div className="h-3.5 w-16 rounded bg-white/[0.08]" />
                          <div className="h-2.5 w-28 rounded bg-white/[0.05]" />
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-4">
                      <div className="ml-auto h-4 w-20 rounded bg-white/[0.07]" />
                    </td>
                    <td className="px-3 py-4">
                      <div className="ml-auto h-4 w-20 rounded bg-white/[0.06]" />
                    </td>
                    <td className="px-3 py-4">
                      <div className="ml-auto h-6 w-24 rounded-full bg-white/[0.07]" />
                    </td>
                    <td className="hidden px-3 py-4 md:table-cell">
                      <div className="mx-auto h-6 w-20 rounded bg-white/[0.05]" />
                    </td>
                    <td className="hidden px-3 py-4 sm:table-cell">
                      <div className="ml-auto h-4 w-20 rounded bg-white/[0.06]" />
                    </td>
                    <td className="hidden py-4 pl-3 pr-5 xl:table-cell">
                      <div className="ml-auto h-5 w-20 rounded-full bg-white/[0.05]" />
                    </td>
                    <td className="pr-4" />
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-16 text-center text-sm text-[#9B9BA6]"
                  >
                    No Solana RWAs match &ldquo;{searchQuery}&rdquo;.
                  </td>
                </tr>
              ) : (
                filtered.map((asset) => {
                  const isSelected = selectedRwaId === asset.rwaId;
                  const spreadPillClass =
                    asset.direction === "premium"
                      ? "bg-[#FF6B6B]/12 text-[#FF6B6B]"
                      : asset.direction === "discount"
                        ? "bg-[#2EC971]/12 text-[#2EC971]"
                        : "bg-white/[0.06] text-[#9B9BA6]";

                  const change24h = asset.priceChange24hPct;
                  const changeColor =
                    change24h === null
                      ? "text-[#6B6B76]"
                      : change24h >= 0
                        ? "text-[#2EC971]"
                        : "text-[#FF6B6B]";

                  const topFlag =
                    asset.riskFlags.find((f) => f.severity === "danger") ??
                    asset.riskFlags.find((f) => f.severity === "warning") ??
                    asset.riskFlags[0];

                  return (
                    <tr
                      key={asset.rwaId}
                      onClick={() => onSelectAsset(asset.rwaId)}
                      className={`group transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[#26262E]"
                          : "hover:bg-[#222227]"
                      }`}
                    >
                      {/* 1. Asset */}
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-3">
                          <TokenAvatar
                            src={asset.image}
                            symbol={asset.symbol}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold text-[#F5F5F7]">
                                {asset.symbol}
                              </span>
                              <span className="rounded-md bg-[#252529] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#9B9BA6]">
                                {asset.assetType}
                              </span>
                              {asset.solanaIssuers.length > 1 && (
                                <span className="hidden sm:inline rounded-md bg-[#AB9FF2]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#AB9FF2]">
                                  {asset.solanaIssuers.length} issuers
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-[#9B9BA6] max-w-[180px] sm:max-w-[220px]">
                              {asset.name}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Solana DEX Price */}
                      <td className="px-3 py-3.5 text-right">
                        <div className="font-mono text-sm font-medium tabular-nums text-[#F5F5F7]">
                          {formatUsd(asset.dexPriceUsd)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#6B6B76] truncate">
                          {asset.primarySolana.symbol} ·{" "}
                          {asset.primarySolana.topDex ?? "Solana DEX"}
                        </div>
                      </td>

                      {/* 3. Global Reference Price */}
                      <td className="px-3 py-3.5 text-right">
                        <div className="font-mono text-sm tabular-nums text-[#D5D5DE]">
                          {formatUsd(asset.referencePriceUsd)}
                        </div>
                        <div
                          className={`mt-0.5 font-mono text-[11px] tabular-nums ${changeColor}`}
                        >
                          {formatPct(change24h, 2)} 24h
                        </div>
                      </td>

                      {/* 4. Parity Spread */}
                      <td className="px-3 py-3.5 text-right">
                        <div className="inline-flex flex-col items-end">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${spreadPillClass}`}
                          >
                            {formatBps(asset.spreadBps)}
                          </span>
                          <span className="mt-1 font-mono text-[11px] tabular-nums text-[#6B6B76]">
                            {formatPct(asset.spreadPct, 2)}{" "}
                            {asset.direction === "parity"
                              ? "parity"
                              : asset.direction}
                          </span>
                        </div>
                      </td>

                      {/* 5. 7d Trend */}
                      <td className="hidden px-3 py-3.5 md:table-cell">
                        <div className="flex justify-center">
                          <Sparkline data={asset.sparkline7d} />
                        </div>
                      </td>

                      {/* 6. Solana TVL & 24h Volume */}
                      <td className="hidden px-3 py-3.5 sm:table-cell text-right">
                        <div className="font-mono text-xs font-medium tabular-nums text-[#F5F5F7]">
                          {formatCompactUsd(asset.totalSolanaLiquidityUsd)}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6B6B76]">
                          {formatCompactUsd(asset.totalSolanaVolume24hUsd)} vol
                        </div>
                        <div className="ml-auto mt-1.5 h-1 w-16 overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className="h-full rounded-full bg-[#AB9FF2]"
                            style={{
                              width: `${Math.max(8, asset.liquidityScore)}%`,
                            }}
                          />
                        </div>
                      </td>

                      {/* 7. Risk Status */}
                      <td className="hidden py-3.5 pl-3 pr-5 xl:table-cell text-right">
                        {topFlag ? (
                          <span
                            title={topFlag.detail}
                            className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium ${
                              topFlag.severity === "danger"
                                ? "bg-[#FF6B6B]/12 text-[#FF6B6B]"
                                : topFlag.severity === "warning"
                                  ? "bg-[#F5B74C]/12 text-[#F5B74C]"
                                  : "bg-white/[0.06] text-[#9B9BA6]"
                            }`}
                          >
                            {topFlag.label}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#2EC971]/10 px-2.5 py-1 text-[11px] font-medium text-[#2EC971]">
                            <CheckCircle2 className="h-3 w-3" />
                            Healthy
                          </span>
                        )}
                      </td>

                      {/* Chevron */}
                      <td className="py-3.5 pr-4 text-right">
                        <ChevronRight className="h-4 w-4 text-[#6B6B76] transition-transform group-hover:translate-x-0.5 group-hover:text-[#F5F5F7]" />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
