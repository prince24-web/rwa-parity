"use client";

import { useEffect, useState } from "react";
import {
  Calculator,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Cpu,
  Briefcase,
  ExternalLink,
  Loader2,
  Terminal,
} from "lucide-react";
import type { ParityBoardAsset, SolanaIssuerToken } from "@/lib/rwa-engine";
import type {
  MainnetSimulationResult,
  TradeSide,
  TrueNetEdgeAnalysis,
} from "@/lib/solana-execution";
import {
  formatBps,
  formatCompactUsd,
  formatUsd,
  shortenAddress,
} from "@/lib/format";

interface ExecutionSimulatorProps {
  asset: ParityBoardAsset;
  issuer: SolanaIssuerToken;
  availablePaperUsdc: number;
  onOpenPaperTrade: (analysis: TrueNetEdgeAnalysis) => { error?: string };
  onViewPortfolio: () => void;
}

const PRESET_SIZES = [500, 2500, 10000, 25000];
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export function ExecutionSimulator({
  asset,
  issuer,
  availablePaperUsdc,
  onOpenPaperTrade,
  onViewPortfolio,
}: ExecutionSimulatorProps) {
  // Default to arbitrage-favorable side: Buy on Discount, Sell on Premium
  const defaultSide: TradeSide =
    (issuer.spreadBps ?? asset.spreadBps) > 10 ? "sell" : "buy";

  const [side, setSide] = useState<TradeSide>(defaultSide);
  const [sizeInput, setSizeInput] = useState<string>("2500");
  const [analysis, setAnalysis] = useState<TrueNetEdgeAnalysis | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [simulating, setSimulating] = useState(false);
  const [simResult, setSimResult] = useState<MainnetSimulationResult | null>(
    null
  );
  const [simError, setSimError] = useState<string | null>(null);
  const [showLogs, setShowLogs] = useState(false);

  const [paperFeedback, setPaperFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Reset side & receipts when switching asset or issuer
  useEffect(() => {
    const nextSide: TradeSide =
      (issuer.spreadBps ?? asset.spreadBps) > 10 ? "sell" : "buy";
    setSide(nextSide);
    setSimResult(null);
    setSimError(null);
    setPaperFeedback(null);
  }, [asset.rwaId, issuer.solanaMint, issuer.spreadBps, asset.spreadBps]);

  // Debounced live quote fetch
  useEffect(() => {
    const sizeNum = Number(sizeInput);
    if (!Number.isFinite(sizeNum) || sizeNum < 10) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setQuoting(true);
      setQuoteError(null);
      setSimResult(null);
      setPaperFeedback(null);

      const url = `/api/solana/quote?rwaId=${encodeURIComponent(asset.rwaId)}&mint=${encodeURIComponent(issuer.solanaMint)}&side=${side}&sizeUsd=${sizeNum}&slippageBps=50`;

      fetch(url, { signal: controller.signal })
        .then(async (res) => {
          const json = await res.json();
          if (!res.ok) {
            throw new Error(json?.error?.message || "Failed to fetch quote");
          }
          setAnalysis(json as TrueNetEdgeAnalysis);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setQuoteError(err instanceof Error ? err.message : "Quote error");
        })
        .finally(() => {
          if (!controller.signal.aborted) setQuoting(false);
        });
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [asset.rwaId, issuer.solanaMint, side, sizeInput]);

  const handleDryRun = async () => {
    if (!analysis) return;
    setSimulating(true);
    setSimError(null);
    try {
      const res = await fetch("/api/solana/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tokenMint: issuer.solanaMint,
          poolAddress: analysis.hops[0]?.poolId ?? issuer.topPoolAddress,
          quoteSource: analysis.quoteSource,
          hopsCount: Math.max(1, analysis.hops.length),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Simulation failed");
      }
      setSimResult(json as MainnetSimulationResult);
    } catch (err) {
      setSimError(
        err instanceof Error ? err.message : "Mainnet dry-run failed"
      );
    } finally {
      setSimulating(false);
    }
  };

  const handlePaperTrade = () => {
    if (!analysis) return;
    const res = onOpenPaperTrade(analysis);
    if (res.error) {
      setPaperFeedback({ type: "err", text: res.error });
    } else {
      setPaperFeedback({
        type: "ok",
        text: `Opened $${analysis.tradeSizeUsd.toLocaleString()} paper ${analysis.side.toUpperCase()} on ${issuer.symbol} @ ${formatUsd(analysis.effectivePriceUsd)}.`,
      });
    }
  };

  const verdictStyle = !analysis
    ? null
    : analysis.verdict === "EXECUTABLE_EDGE"
      ? {
          bg: "bg-[#2EC971]/10 border-[#2EC971]/25",
          text: "text-[#2EC971]",
          label: "Executable Edge",
          Icon: CheckCircle2,
        }
      : analysis.verdict === "MARGINAL_EDGE"
        ? {
            bg: "bg-[#F5B74C]/10 border-[#F5B74C]/25",
            text: "text-[#F5B74C]",
            label: "Marginal Edge",
            Icon: AlertTriangle,
          }
        : analysis.verdict === "ADVERSE_DIRECTION"
          ? {
              bg: "bg-[#252529] border-white/[0.08]",
              text: "text-[#9B9BA6]",
              label: "Adverse Direction",
              Icon: AlertTriangle,
            }
          : {
              bg: "bg-[#FF6B6B]/10 border-[#FF6B6B]/25",
              text: "text-[#FF6B6B]",
              label: "Slippage Exceeds Spread",
              Icon: XCircle,
            };

  const raydiumSwapUrl = `https://raydium.io/swap/?inputMint=${
    side === "buy" ? USDC_MINT : issuer.solanaMint
  }&outputMint=${side === "buy" ? issuer.solanaMint : USDC_MINT}`;

  return (
    <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.07] p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-[#AB9FF2]" />
          <h3 className="text-sm font-semibold text-[#F5F5F7]">
            True Net Edge &amp; Solana Execution
          </h3>
        </div>
        {analysis && (
          <span className="rounded-full bg-[#252529] border border-white/[0.06] px-2.5 py-0.5 text-[10px] font-medium text-[#9B9BA6]">
            Quote: {analysis.quoteSource}
          </span>
        )}
      </div>

      {/* Direction Toggle + Trade Size Input */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        {/* Side Toggle */}
        <div className="sm:col-span-5 flex items-center gap-1 rounded-xl bg-[#252529] p-1">
          <button
            type="button"
            onClick={() => setSide("buy")}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
              side === "buy"
                ? "bg-[#2EC971] text-[#121214]"
                : "text-[#9B9BA6] hover:text-[#F5F5F7]"
            }`}
          >
            Buy {issuer.symbol}
          </button>
          <button
            type="button"
            onClick={() => setSide("sell")}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
              side === "sell"
                ? "bg-[#FF6B6B] text-[#121214]"
                : "text-[#9B9BA6] hover:text-[#F5F5F7]"
            }`}
          >
            Sell {issuer.symbol}
          </button>
        </div>

        {/* USDC Trade Size Input */}
        <div className="sm:col-span-7 flex items-center gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#6B6B76]">
              $
            </span>
            <input
              type="number"
              min={10}
              max={1000000}
              step={100}
              value={sizeInput}
              onChange={(e) => setSizeInput(e.target.value)}
              aria-label="Trade size in USDC"
              className="w-full rounded-xl bg-[#161619] border border-white/[0.08] py-2 pl-7 pr-14 font-mono text-xs font-medium tabular-nums text-[#F5F5F7] focus:border-[#AB9FF2]/60 focus:outline-none"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-[#6B6B76]">
              USDC
            </span>
          </div>

          <div className="flex items-center gap-1">
            {PRESET_SIZES.map((sz) => {
              const active = Number(sizeInput) === sz;
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setSizeInput(String(sz))}
                  className={`rounded-lg px-2 py-2 font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                    active
                      ? "bg-[#AB9FF2] text-[#121214] font-semibold"
                      : "bg-[#252529] text-[#9B9BA6] hover:text-[#F5F5F7]"
                  }`}
                >
                  {sz >= 1000 ? `$${sz / 1000}K` : `$${sz}`}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Loading / Error / Analysis */}
      {quoteError && (
        <div className="rounded-xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/25 px-3.5 py-2.5 text-xs text-[#FF9B9B]">
          {quoteError}
        </div>
      )}

      {quoting && !analysis ? (
        <div className="flex items-center justify-center gap-2 rounded-xl bg-[#161619] border border-white/[0.05] py-8 text-xs text-[#9B9BA6]">
          <Loader2 className="h-4 w-4 animate-spin text-[#AB9FF2]" />
          Routing live Solana quote &amp; computing size curve...
        </div>
      ) : (
        analysis && (
          <div
            className={`space-y-3.5 transition-opacity ${quoting ? "opacity-60" : "opacity-100"}`}
          >
            {/* Verdict Banner */}
            {verdictStyle && (
              <div
                className={`rounded-xl border px-3.5 py-3 flex items-start gap-2.5 ${verdictStyle.bg}`}
              >
                <verdictStyle.Icon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${verdictStyle.text}`}
                />
                <div className="min-w-0 text-xs">
                  <div className={`font-semibold ${verdictStyle.text}`}>
                    {verdictStyle.label}
                  </div>
                  <p className="mt-0.5 leading-relaxed text-[#D5D5DE]">
                    {analysis.verdictReason}
                  </p>
                </div>
              </div>
            )}

            {/* Net Edge Math Ledger */}
            <div className="rounded-xl bg-[#161619] border border-white/[0.06] p-3.5 space-y-2 text-xs font-mono tabular-nums">
              <div className="flex items-center justify-between text-[#9B9BA6]">
                <span className="font-sans">
                  {side === "buy" ? "Estimated Received" : "Estimated Proceeds"}
                </span>
                <span className="text-[#F5F5F7] font-medium">
                  {side === "buy"
                    ? `${analysis.outputTokenAmount.toFixed(4)} ${issuer.symbol} @ ${formatUsd(analysis.effectivePriceUsd)}`
                    : `${formatUsd(analysis.outputTokenAmount)} USDC @ ${formatUsd(analysis.effectivePriceUsd)}`}
                </span>
              </div>

              <div className="flex items-center justify-between text-[#9B9BA6]">
                <span className="font-sans">Gross Parity Edge</span>
                <span
                  className={
                    analysis.grossEdgeBps >= 0
                      ? "text-[#2EC971]"
                      : "text-[#FF6B6B]"
                  }
                >
                  {formatBps(analysis.grossEdgeBps)} (
                  {analysis.grossEdgeUsd >= 0 ? "+" : ""}
                  {formatUsd(analysis.grossEdgeUsd)})
                </span>
              </div>

              <div className="flex items-center justify-between text-[#9B9BA6]">
                <span className="font-sans">
                  Price Impact + Pool Fee ({analysis.poolFeeBps} bps)
                </span>
                <span className="text-[#F5B74C]">
                  -{analysis.totalExecutionCostBps.toFixed(1)} bps (-
                  {formatUsd(analysis.totalExecutionCostUsd)})
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-white/[0.07] pt-2.5 text-sm">
                <span className="font-sans font-semibold text-[#F5F5F7]">
                  True Net Edge
                </span>
                <span
                  className={`font-semibold ${
                    analysis.netEdgeUsd > 0
                      ? "text-[#2EC971]"
                      : "text-[#FF6B6B]"
                  }`}
                >
                  {formatBps(analysis.netEdgeBps)} (
                  {analysis.netEdgeUsd >= 0 ? "+" : ""}
                  {formatUsd(analysis.netEdgeUsd)})
                </span>
              </div>
            </div>

            {/* Max Profitable Size Curve */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#9B9BA6] font-medium">
                  Size-Impact Breakeven Curve
                </span>
                <span className="font-mono tabular-nums text-[#D5D5DE]">
                  Max Profitable Size:{" "}
                  <span
                    className={
                      analysis.maxProfitableSizeUsd > 0
                        ? "text-[#2EC971] font-semibold"
                        : "text-[#FF6B6B] font-semibold"
                    }
                  >
                    {analysis.maxProfitableSizeUsd > 0
                      ? formatCompactUsd(analysis.maxProfitableSizeUsd)
                      : "$0"}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {analysis.sizeCurve.map((pt) => {
                  const isCurrent = Number(sizeInput) === pt.tradeSizeUsd;
                  return (
                    <button
                      key={pt.tradeSizeUsd}
                      type="button"
                      onClick={() => setSizeInput(String(pt.tradeSizeUsd))}
                      className={`rounded-xl p-2.5 text-left border transition-colors cursor-pointer ${
                        isCurrent
                          ? "bg-[#25252C] border-[#AB9FF2]/60"
                          : "bg-[#161619] border-white/[0.06] hover:bg-[#222227]"
                      }`}
                    >
                      <div className="font-mono text-[11px] font-semibold text-[#F5F5F7]">
                        {formatCompactUsd(pt.tradeSizeUsd)}
                      </div>
                      <div
                        className={`mt-1 font-mono text-[11px] font-medium tabular-nums ${
                          pt.profitable ? "text-[#2EC971]" : "text-[#FF6B6B]"
                        }`}
                      >
                        {formatBps(pt.netEdgeBps)}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#6B6B76]">
                        {pt.priceImpactPct.toFixed(2)}% imp
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleDryRun}
                disabled={simulating}
                className="flex-1 min-w-[175px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#AB9FF2] px-3.5 py-2.5 text-xs font-semibold text-[#121214] transition-colors hover:bg-[#BDB3F7] disabled:opacity-60 cursor-pointer"
              >
                {simulating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Cpu className="h-3.5 w-3.5" />
                )}
                <span>Dry-Run on Mainnet ($0)</span>
              </button>

              <button
                type="button"
                onClick={handlePaperTrade}
                className="flex-1 min-w-[165px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#252529] border border-white/[0.08] px-3.5 py-2.5 text-xs font-semibold text-[#F5F5F7] transition-colors hover:bg-[#2F2F36] cursor-pointer"
              >
                <Briefcase className="h-3.5 w-3.5 text-[#AB9FF2]" />
                <span>Open Paper Trade</span>
              </button>

              <a
                href={raydiumSwapUrl}
                target="_blank"
                rel="noreferrer"
                title="Open live swap pair on Raydium"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#161619] border border-white/[0.07] px-3 py-2.5 text-xs font-medium text-[#9B9BA6] hover:bg-[#252529] hover:text-[#F5F5F7] transition-colors"
              >
                <span>Raydium</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div className="text-[11px] text-[#6B6B76] font-mono tabular-nums">
              Virtual desk balance: {formatUsd(availablePaperUsdc)} USDC ·
              Paper trading &amp; mainnet dry-runs spend $0 real SOL
            </div>

            {/* Paper Trade Confirmation */}
            {paperFeedback && (
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  paperFeedback.type === "ok"
                    ? "bg-[#2EC971]/10 border-[#2EC971]/25 text-[#2EC971]"
                    : "bg-[#FF6B6B]/10 border-[#FF6B6B]/25 text-[#FF9B9B]"
                }`}
              >
                <span>{paperFeedback.text}</span>
                {paperFeedback.type === "ok" && (
                  <button
                    type="button"
                    onClick={onViewPortfolio}
                    className="shrink-0 font-semibold underline hover:text-[#F5F5F7] cursor-pointer"
                  >
                    View Desk →
                  </button>
                )}
              </div>
            )}

            {/* Mainnet Dry-Run Error */}
            {simError && (
              <div className="rounded-xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/25 px-3.5 py-2.5 text-xs text-[#FF9B9B]">
                {simError}
              </div>
            )}

            {/* Verified Solana Mainnet RPC Dry-Run Receipt */}
            {simResult && (
              <div className="rounded-xl bg-[#161619] border border-[#2EC971]/30 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-[#2EC971]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Solana Mainnet RPC Verified ($0 Spent)
                  </div>
                  <span className="font-mono text-[10px] tabular-nums text-[#6B6B76]">
                    Slot {simResult.slot.toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono tabular-nums text-[11px]">
                  <div className="rounded-lg bg-[#1C1C1F] p-2">
                    <div className="font-sans text-[10px] text-[#6B6B76]">
                      Token Program
                    </div>
                    <div className="mt-0.5 text-[#F5F5F7] font-medium">
                      {simResult.tokenProgram}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#1C1C1F] p-2">
                    <div className="font-sans text-[10px] text-[#6B6B76]">
                      Pool State
                    </div>
                    <div className="mt-0.5 text-[#2EC971] font-medium">
                      {simResult.poolVerified ? "Active Onchain" : "Routed"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#1C1C1F] p-2">
                    <div className="font-sans text-[10px] text-[#6B6B76]">
                      Est. Compute
                    </div>
                    <div className="mt-0.5 text-[#F5F5F7]">
                      {(simResult.estimatedComputeUnits / 1000).toFixed(0)}k CU
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#1C1C1F] p-2">
                    <div className="font-sans text-[10px] text-[#6B6B76]">
                      Est. Gas Fee
                    </div>
                    <div className="mt-0.5 text-[#F5F5F7]">
                      {simResult.estimatedNetworkFeeSol} SOL
                    </div>
                  </div>
                </div>

                {simResult.poolAddress && (
                  <div className="text-[11px] text-[#9B9BA6] font-mono">
                    Verified pool: {shortenAddress(simResult.poolAddress, 6)} ·
                    Priority fee:{" "}
                    {simResult.estimatedPriorityFeeMicroLamports.toLocaleString()}{" "}
                    µLamports/CU
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowLogs((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#AB9FF2] hover:underline cursor-pointer"
                >
                  <Terminal className="h-3 w-3" />
                  {showLogs ? "Hide RPC Verification Logs" : "Show RPC Verification Logs"}
                </button>

                {showLogs && (
                  <pre className="overflow-x-auto rounded-lg bg-[#121214] border border-white/[0.06] p-2.5 font-mono text-[10px] leading-relaxed text-[#9B9BA6]">
                    {simResult.simulationLogs.join("\n")}
                  </pre>
                )}
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
