"use client";

import { useState } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import type { HistoricalSpreadPoint } from "@/lib/parity-math";
import {
  formatBps,
  formatChartTime,
  formatPct,
  formatShortChartTick,
  formatUsd,
} from "@/lib/format";

interface SpreadChartProps {
  series: HistoricalSpreadPoint[];
  meanBps: number;
  symbol: string;
}

type ChartMode = "spread" | "prices";

interface TooltipPayloadEntry {
  payload?: HistoricalSpreadPoint;
}

function CustomChartTooltip({
  active,
  payload,
  mode,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  mode: ChartMode;
}) {
  if (!active || !payload?.length || !payload[0].payload) return null;
  const pt = payload[0].payload;
  const spreadColor =
    pt.spreadBps > 10
      ? "text-[#FF6B6B]"
      : pt.spreadBps < -10
        ? "text-[#2EC971]"
        : "text-[#F5F5F7]";

  return (
    <div className="rounded-xl bg-[#161619] border border-white/[0.11] px-3.5 py-2.5 shadow-2xl text-xs">
      <div className="text-[11px] font-medium text-[#9B9BA6]">
        {formatChartTime(pt.timestamp)}
      </div>
      <div className="mt-2 space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-5">
          <span className="text-[#9B9BA6]">Parity Spread</span>
          <span className={`font-semibold ${spreadColor}`}>
            {formatBps(pt.spreadBps)} ({formatPct(pt.spreadPct, 2)})
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-[#9B9BA6]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#AB9FF2]" />
            Solana DEX
          </span>
          <span className="text-[#F5F5F7]">{formatUsd(pt.dexPrice)}</span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-[#9B9BA6]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#7A7A86]" />
            Reference
          </span>
          <span className="text-[#D5D5DE]">{formatUsd(pt.refPrice)}</span>
        </div>
        {mode === "spread" && pt.dexVolumeUsd > 0 && (
          <div className="flex items-center justify-between gap-5 pt-1 border-t border-white/[0.06]">
            <span className="text-[#6B6B76]">1h Pool Vol</span>
            <span className="text-[#9B9BA6]">
              {formatUsd(pt.dexVolumeUsd)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function SpreadChart({ series, meanBps, symbol }: SpreadChartProps) {
  const [mode, setMode] = useState<ChartMode>("spread");

  if (!series || series.length < 2) {
    return (
      <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-6 text-center text-xs text-[#9B9BA6]">
        Not enough overlapping 7-day Solana DEX &amp; reference candles for{" "}
        {symbol} yet.
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4 sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-[#F5F5F7]">
            {mode === "spread"
              ? "7-Day Parity Spread History"
              : "Solana DEX vs. Global Reference (7D)"}
          </h3>
          <p className="mt-0.5 text-[11px] text-[#9B9BA6]">
            {mode === "spread"
              ? `${series.length} hourly candles · dashed line marks 0 bps parity (7d avg ${formatBps(meanBps)})`
              : `Hourly Solana pool close vs. CoinGecko global RWA reference price`}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1 rounded-xl bg-[#252529] p-1 w-fit">
          <button
            type="button"
            onClick={() => setMode("spread")}
            className={`whitespace-nowrap rounded-lg px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              mode === "spread"
                ? "bg-[#AB9FF2] text-[#121214] font-semibold"
                : "text-[#9B9BA6] hover:text-[#F5F5F7]"
            }`}
          >
            Spread (bps)
          </button>
          <button
            type="button"
            onClick={() => setMode("prices")}
            className={`whitespace-nowrap rounded-lg px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              mode === "prices"
                ? "bg-[#AB9FF2] text-[#121214] font-semibold"
                : "text-[#9B9BA6] hover:text-[#F5F5F7]"
            }`}
          >
            Price Overlay ($)
          </button>
        </div>
      </div>

      <div className="mt-4 h-[250px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={series}
            margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
          >
            <CartesianGrid
              stroke="rgba(255,255,255,0.05)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="timestamp"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={formatShortChartTick}
              tick={{ fill: "#6B6B76", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              minTickGap={44}
            />
            {mode === "spread" ? (
              <>
                <YAxis
                  tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${Math.round(v)}`}
                  tick={{ fill: "#6B6B76", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <ReferenceLine
                  y={0}
                  stroke="rgba(255,255,255,0.28)"
                  strokeDasharray="4 4"
                />
                <Tooltip content={<CustomChartTooltip mode="spread" />} />
                <Area
                  type="monotone"
                  dataKey="spreadBps"
                  stroke="#AB9FF2"
                  strokeWidth={2}
                  fill="#AB9FF2"
                  fillOpacity={0.09}
                  isAnimationActive={false}
                />
              </>
            ) : (
              <>
                <YAxis
                  domain={["auto", "auto"]}
                  tickFormatter={(v: number) => `$${v.toFixed(v >= 100 ? 0 : 2)}`}
                  tick={{ fill: "#6B6B76", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={58}
                />
                <Tooltip content={<CustomChartTooltip mode="prices" />} />
                <Line
                  type="monotone"
                  dataKey="refPrice"
                  name="Reference"
                  stroke="#7A7A86"
                  strokeWidth={1.75}
                  strokeDasharray="4 3"
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="dexPrice"
                  name="Solana DEX"
                  stroke="#AB9FF2"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Legend */}
      <div className="mt-3 flex items-center gap-4 text-[11px] text-[#9B9BA6]">
        {mode === "spread" ? (
          <>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#AB9FF2]" />
              Solana DEX vs. Reference (bps)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-[1px] w-3 border-t border-dashed border-white/40" />
              0 bps Parity
            </span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#AB9FF2]" />
              Solana DEX Pool Close
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-[1px] w-3 border-t border-dashed border-[#7A7A86]" />
              Global RWA Reference
            </span>
          </>
        )}
      </div>
    </div>
  );
}
