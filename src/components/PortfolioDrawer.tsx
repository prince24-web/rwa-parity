"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import {
  X,
  Briefcase,
  Wallet,
  RotateCcw,
  Search,
  ExternalLink,
  Loader2,
  CheckCircle2,
  TrendingDown,
} from "lucide-react";
import type { ParityBoardAsset } from "@/lib/rwa-engine";
import {
  markOpenPosition,
  STARTING_PAPER_USDC,
  type PaperPortfolioState,
} from "@/lib/paper-portfolio";
import type { WalletPortfolioSnapshot } from "@/lib/solana-execution";
import {
  formatBps,
  formatPct,
  formatRelativeTime,
  formatUsd,
  shortenAddress,
} from "@/lib/format";

interface PortfolioDrawerProps {
  open: boolean;
  initialTab?: "paper" | "wallet";
  portfolio: PaperPortfolioState;
  assets: ParityBoardAsset[];
  onClose: () => void;
  onClosePosition: (id: string) => void;
  onResetPaper: () => void;
  onSelectAsset: (rwaId: string) => void;
}

export function PortfolioDrawer({
  open,
  initialTab = "paper",
  portfolio,
  assets,
  onClose,
  onClosePosition,
  onResetPaper,
  onSelectAsset,
}: PortfolioDrawerProps) {
  const { publicKey, connected } = useWallet();
  const { setVisible } = useWalletModal();

  const [tab, setTab] = useState<"paper" | "wallet">(initialTab);
  const [addressInput, setAddressInput] = useState("");
  const [walletData, setWalletData] = useState<WalletPortfolioSnapshot | null>(
    null
  );
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  // Auto-populate and scan connected wallet when opened on wallet tab
  useEffect(() => {
    if (!open || tab !== "wallet") return;
    if (connected && publicKey) {
      const addr = publicKey.toBase58();
      setAddressInput(addr);
      scanAddress(addr);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, connected, publicKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const scanAddress = async (addr: string) => {
    const trimmed = addr.trim();
    if (!trimmed) return;
    setScanning(true);
    setScanError(null);
    try {
      const res = await fetch(
        `/api/solana/wallet?address=${encodeURIComponent(trimmed)}`
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to scan Solana wallet");
      }
      setWalletData(json as WalletPortfolioSnapshot);
    } catch (err) {
      setWalletData(null);
      setScanError(err instanceof Error ? err.message : "Wallet scan failed");
    } finally {
      setScanning(false);
    }
  };

  if (!open) return null;

  const openPositions = portfolio.positions
    .filter((p) => p.status === "open")
    .map((p) => markOpenPosition(p, assets));
  const closedPositions = portfolio.positions.filter(
    (p) => p.status === "closed"
  );

  const lockedNotional = openPositions.reduce(
    (s, p) => s + p.notionalUsd,
    0
  );
  const unrealizedPnl = openPositions.reduce(
    (s, p) => s + p.unrealizedPnlUsd,
    0
  );
  const realizedPnl = closedPositions.reduce(
    (s, p) => s + (p.realizedPnlUsd ?? 0),
    0
  );
  const totalEquity = portfolio.usdcBalance + lockedNotional + unrealizedPnl;
  const totalReturnPct =
    ((totalEquity - STARTING_PAPER_USDC) / STARTING_PAPER_USDC) * 100;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-[#161619] border-l border-white/[0.08] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-2 rounded-xl bg-[#252529] p-1">
            <button
              type="button"
              onClick={() => setTab("paper")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === "paper"
                  ? "bg-[#AB9FF2] text-[#121214]"
                  : "text-[#9B9BA6] hover:text-[#F5F5F7]"
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Paper Desk ({openPositions.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("wallet")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === "wallet"
                  ? "bg-[#AB9FF2] text-[#121214]"
                  : "text-[#9B9BA6] hover:text-[#F5F5F7]"
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Onchain Wallet</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close portfolio drawer"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#252529] text-[#9B9BA6] hover:bg-[#2F2F36] hover:text-[#F5F5F7] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === "paper" ? (
            <>
              {/* Paper Equity Summary */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4">
                  <div className="text-[11px] text-[#9B9BA6]">
                    Virtual Equity
                  </div>
                  <div className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-[#F5F5F7]">
                    {formatUsd(totalEquity)}
                  </div>
                  <div
                    className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                      totalReturnPct >= 0 ? "text-[#2EC971]" : "text-[#FF6B6B]"
                    }`}
                  >
                    {formatPct(totalReturnPct, 2)} vs. $10K
                  </div>
                </div>

                <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4">
                  <div className="text-[11px] text-[#9B9BA6]">
                    Available USDC
                  </div>
                  <div className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-[#F5F5F7]">
                    {formatUsd(portfolio.usdcBalance)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6B6B76]">
                    {formatUsd(lockedNotional)} deployed
                  </div>
                </div>

                <div className="col-span-2 sm:col-span-1 rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4">
                  <div className="text-[11px] text-[#9B9BA6]">
                    Total Paper PnL
                  </div>
                  <div
                    className={`mt-1.5 font-mono text-lg font-semibold tabular-nums ${
                      unrealizedPnl + realizedPnl >= 0
                        ? "text-[#2EC971]"
                        : "text-[#FF6B6B]"
                    }`}
                  >
                    {unrealizedPnl + realizedPnl >= 0 ? "+" : ""}
                    {formatUsd(unrealizedPnl + realizedPnl)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6B6B76]">
                    Realized {realizedPnl >= 0 ? "+" : ""}
                    {formatUsd(realizedPnl)}
                  </div>
                </div>
              </div>

              {/* Open Positions */}
              <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] overflow-hidden">
                <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
                  <span className="text-xs font-semibold text-[#F5F5F7]">
                    Open Paper Positions ({openPositions.length})
                  </span>
                  <button
                    type="button"
                    onClick={onResetPaper}
                    className="inline-flex items-center gap-1 text-[11px] text-[#9B9BA6] hover:text-[#F5F5F7] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset $10K
                  </button>
                </div>

                {openPositions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#9B9BA6] space-y-1">
                    <div>No open paper positions yet.</div>
                    <div className="text-[#6B6B76]">
                      Click any Solana RWA on the Parity Board and use{" "}
                      <span className="text-[#D5D5DE]">Open Paper Trade</span>{" "}
                      to test spread mean-reversion risk-free.
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.04]">
                    {openPositions.map((pos) => (
                      <div key={pos.id} className="p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                pos.side === "buy"
                                  ? "bg-[#2EC971]/12 text-[#2EC971]"
                                  : "bg-[#FF6B6B]/12 text-[#FF6B6B]"
                              }`}
                            >
                              {pos.side}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onSelectAsset(pos.rwaId);
                              }}
                              className="text-sm font-semibold text-[#F5F5F7] hover:text-[#AB9FF2] cursor-pointer"
                            >
                              {pos.tokenSymbol}
                            </button>
                            <span className="text-xs text-[#6B6B76]">
                              {pos.issuer}
                            </span>
                            {pos.converged && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#2EC971]/12 px-2 py-0.5 text-[10px] font-medium text-[#2EC971]">
                                <TrendingDown className="h-3 w-3" />
                                Converging
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onClosePosition(pos.id)}
                            className="rounded-lg bg-[#252529] px-2.5 py-1 text-[11px] font-medium text-[#F5F5F7] hover:bg-[#32323A] cursor-pointer"
                          >
                            Close
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                          <div>
                            <div className="font-sans text-[10px] text-[#6B6B76]">
                              Size / Entry
                            </div>
                            <div className="text-[#F5F5F7]">
                              {formatUsd(pos.notionalUsd)} @{" "}
                              {formatUsd(pos.entryEffectivePriceUsd)}
                            </div>
                          </div>
                          <div>
                            <div className="font-sans text-[10px] text-[#6B6B76]">
                              Spread Drift
                            </div>
                            <div className="text-[#D5D5DE]">
                              {formatBps(pos.entrySpreadBps)} →{" "}
                              {formatBps(pos.currentSpreadBps)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-sans text-[10px] text-[#6B6B76]">
                              Live Mark PnL
                            </div>
                            <div
                              className={`font-semibold ${
                                pos.unrealizedPnlUsd >= 0
                                  ? "text-[#2EC971]"
                                  : "text-[#FF6B6B]"
                              }`}
                            >
                              {pos.unrealizedPnlUsd >= 0 ? "+" : ""}
                              {formatUsd(pos.unrealizedPnlUsd)} (
                              {formatPct(pos.unrealizedPnlPct, 2)})
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Closed Trade History */}
              {closedPositions.length > 0 && (
                <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] overflow-hidden">
                  <div className="border-b border-white/[0.06] px-4 py-3 text-xs font-semibold text-[#F5F5F7]">
                    Closed History ({closedPositions.length})
                  </div>
                  <div className="divide-y divide-white/[0.04]">
                    {closedPositions.map((pos) => (
                      <div
                        key={pos.id}
                        className="flex items-center justify-between px-4 py-2.5 text-xs font-mono tabular-nums"
                      >
                        <div className="flex items-center gap-2">
                          <span className="uppercase text-[10px] text-[#9B9BA6]">
                            {pos.side}
                          </span>
                          <span className="font-sans font-medium text-[#F5F5F7]">
                            {pos.tokenSymbol}
                          </span>
                          <span className="text-[11px] text-[#6B6B76]">
                            {formatUsd(pos.notionalUsd)}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className={
                              (pos.realizedPnlUsd ?? 0) >= 0
                                ? "text-[#2EC971]"
                                : "text-[#FF6B6B]"
                            }
                          >
                            {(pos.realizedPnlUsd ?? 0) >= 0 ? "+" : ""}
                            {formatUsd(pos.realizedPnlUsd)}
                          </span>
                          <span className="text-[10px] text-[#6B6B76]">
                            {pos.closedAt
                              ? formatRelativeTime(pos.closedAt)
                              : ""}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Onchain Solana Wallet Scanner */
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#F5F5F7]">
                      Mainnet Solana RWA Wallet Scanner
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#9B9BA6]">
                      Scans both SPL Token &amp; Token-2022 accounts on Solana
                      Mainnet ($0 read-only).
                    </p>
                  </div>
                  {!connected && (
                    <button
                      type="button"
                      onClick={() => setVisible(true)}
                      className="shrink-0 rounded-xl bg-[#AB9FF2] px-3 py-1.5 text-xs font-semibold text-[#121214] hover:bg-[#BDB3F7] cursor-pointer"
                    >
                      Connect Wallet
                    </button>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    scanAddress(addressInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={addressInput}
                    onChange={(e) => setAddressInput(e.target.value)}
                    placeholder="Paste any Solana mainnet wallet address..."
                    className="flex-1 rounded-xl bg-[#161619] border border-white/[0.08] px-3.5 py-2 font-mono text-xs text-[#F5F5F7] placeholder:text-[#6B6B76] focus:border-[#AB9FF2]/60 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={scanning || !addressInput.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#252529] px-3.5 py-2 text-xs font-semibold text-[#F5F5F7] hover:bg-[#2F2F36] disabled:opacity-50 cursor-pointer"
                  >
                    {scanning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#AB9FF2]" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    <span>Scan</span>
                  </button>
                </form>
              </div>

              {scanError && (
                <div className="rounded-xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/25 px-4 py-3 text-xs text-[#FF9B9B]">
                  {scanError}
                </div>
              )}

              {walletData && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-[#9B9BA6] px-1">
                    <span className="inline-flex items-center gap-1.5 font-mono">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#2EC971]" />
                      {shortenAddress(walletData.address, 6)}
                    </span>
                    <a
                      href={`https://solscan.io/account/${walletData.address}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#AB9FF2] hover:underline"
                    >
                      Solscan <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  <div className="grid grid-cols-3 gap-3 font-mono tabular-nums">
                    <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-3.5">
                      <div className="font-sans text-[11px] text-[#9B9BA6]">
                        SOL Balance
                      </div>
                      <div className="mt-1 text-base font-semibold text-[#F5F5F7]">
                        {walletData.solBalance} SOL
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-3.5">
                      <div className="font-sans text-[11px] text-[#9B9BA6]">
                        USDC Balance
                      </div>
                      <div className="mt-1 text-base font-semibold text-[#F5F5F7]">
                        {formatUsd(walletData.usdcBalance)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-3.5">
                      <div className="font-sans text-[11px] text-[#9B9BA6]">
                        Solana RWAs
                      </div>
                      <div className="mt-1 text-base font-semibold text-[#AB9FF2]">
                        {formatUsd(walletData.totalRwaDexValueUsd)}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] overflow-hidden">
                    <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3 text-xs">
                      <span className="font-semibold text-[#F5F5F7]">
                        Tracked RWA Holdings ({walletData.holdings.length})
                      </span>
                      <span className="font-mono text-[11px] text-[#6B6B76]">
                        {walletData.scannedTokenAccounts} token accounts scanned
                      </span>
                    </div>

                    {walletData.holdings.length === 0 ? (
                      <div className="p-5 text-xs text-[#9B9BA6]">
                        No tracked Solana RWA tokens (xStocks, Ondo, Backpack,
                        Gold) found in this wallet.
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.04]">
                        {walletData.holdings.map((h) => (
                          <button
                            key={h.mint}
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectAsset(h.rwaId);
                            }}
                            className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-white/[0.02] cursor-pointer"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-[#F5F5F7]">
                                  {h.tokenSymbol}
                                </span>
                                <span className="rounded bg-[#252529] px-1.5 py-0.5 text-[10px] text-[#9B9BA6]">
                                  {h.program}
                                </span>
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-[#6B6B76]">
                                {h.balanceUi} {h.tokenSymbol} · {h.issuer}
                              </div>
                            </div>
                            <div className="text-right font-mono text-xs tabular-nums">
                              <div className="font-medium text-[#F5F5F7]">
                                {formatUsd(h.dexValueUsd)}
                              </div>
                              <div
                                className={`text-[11px] ${
                                  h.spreadBps >= 0
                                    ? "text-[#FF6B6B]"
                                    : "text-[#2EC971]"
                                }`}
                              >
                                {formatBps(h.spreadBps)} parity
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
