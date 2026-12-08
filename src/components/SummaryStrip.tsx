"use client";

import { ArrowUpRight } from "lucide-react";
import type { ParityBoardSummary } from "@/lib/rwa-engine";
import { formatBps, formatCompactUsd } from "@/lib/format";

interface SummaryStripProps {
  summary: ParityBoardSummary | null;
  loading: boolean;
  onSelectAsset: (rwaId: string) => void;
}

export function SummaryStrip({
  summary,
  loading,
  onSelectAsset,
}: SummaryStripProps) {
  if (loading || !summary) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[104px] rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4 animate-pulse"
          >
            <div className="h-3 w-24 rounded bg-white/[0.06]" />
            <div className="mt-4 h-6 w-28 rounded bg-white/[0.08]" />
            <div className="mt-2 h-3 w-20 rounded bg-white/[0.05]" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {/* Card 1: Tracked Solana RWAs */}
      <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4">
        <div className="text-xs font-medium text-[#9B9BA6]">
          Tracked Solana RWAs
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="font-mono text-2xl font-semibold tabular-nums text-[#F5F5F7]">
            {summary.totalTrackedAssets}
          </span>
          <span className="text-xs text-[#6B6B76]">assets</span>
        </div>
        <div className="mt-1.5 text-xs text-[#9B9BA6] tabular-nums">
          {summary.totalSolanaIssuers} Solana tokens · avg{" "}
          <span className="font-mono text-[#F5F5F7]">
            {summary.avgAbsSpreadBps.toFixed(1)} bps
          </span>
        </div>
      </div>

      {/* Card 2: Solana Liquidity & 24h Volume */}
      <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4">
        <div className="text-xs font-medium text-[#9B9BA6]">
          Solana DEX Liquidity
        </div>
        <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F5F5F7]">
          {formatCompactUsd(summary.totalSolanaLiquidityUsd)}
        </div>
        <div className="mt-1.5 text-xs text-[#9B9BA6] tabular-nums">
          24h DEX vol{" "}
          <span className="font-mono text-[#F5F5F7]">
            {formatCompactUsd(summary.totalSolanaVolume24hUsd)}
          </span>
        </div>
      </div>

      {/* Card 3: Widest Premium (clickable) */}
      <button
        type="button"
        disabled={!summary.widestPremium}
        onClick={() =>
          summary.widestPremium && onSelectAsset(summary.widestPremium.rwaId)
        }
        className="group text-left rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4 transition-colors hover:bg-[#232328] hover:border-white/[0.11] disabled:cursor-default cursor-pointer"
      >
        <div className="flex items-center justify-between text-xs font-medium text-[#9B9BA6]">
          <span>Widest Premium</span>
          {summary.widestPremium && (
            <ArrowUpRight className="h-3.5 w-3.5 text-[#6B6B76] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F5F5F7]" />
          )}
        </div>
        {summary.widestPremium ? (
          <>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-[#FF6B6B]">
                {formatBps(summary.widestPremium.spreadBps)}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-[#9B9BA6]">
              <span className="font-semibold text-[#F5F5F7]">
                {summary.widestPremium.symbol}
              </span>{" "}
              above reference
            </div>
          </>
        ) : (
          <div className="mt-3 text-sm text-[#6B6B76]">No active premiums</div>
        )}
      </button>

      {/* Card 4: Widest Discount (clickable) */}
      <button
        type="button"
        disabled={!summary.widestDiscount}
        onClick={() =>
          summary.widestDiscount && onSelectAsset(summary.widestDiscount.rwaId)
        }
        className="group text-left rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4 transition-colors hover:bg-[#232328] hover:border-white/[0.11] disabled:cursor-default cursor-pointer"
      >
        <div className="flex items-center justify-between text-xs font-medium text-[#9B9BA6]">
          <span>Widest Discount</span>
          {summary.widestDiscount && (
            <ArrowUpRight className="h-3.5 w-3.5 text-[#6B6B76] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F5F5F7]" />
          )}
        </div>
        {summary.widestDiscount ? (
          <>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-[#2EC971]">
                {formatBps(summary.widestDiscount.spreadBps)}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-[#9B9BA6]">
              <span className="font-semibold text-[#F5F5F7]">
                {summary.widestDiscount.symbol}
              </span>{" "}
              below reference
            </div>
          </>
        ) : (
          <div className="mt-3 text-sm text-[#6B6B76]">
            No active discounts
          </div>
        )}
      </button>
    </div>
  );
}
