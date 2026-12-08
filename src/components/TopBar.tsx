"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import {
  RefreshCw,
  Wallet,
  Clock,
  Briefcase,
  LogOut,
  Search,
} from "lucide-react";
import type { TradFiMarketClock } from "@/lib/market-clock";
import {
  formatCountdown,
  formatRelativeTime,
  shortenAddress,
} from "@/lib/format";

interface TopBarProps {
  marketClock: TradFiMarketClock | null;
  fetchedAt: string | null;
  refreshing: boolean;
  openPaperCount: number;
  onRefresh: () => void;
  onOpenPortfolio: (tab: "paper" | "wallet") => void;
}

export function TopBar({
  marketClock,
  fetchedAt,
  refreshing,
  openPaperCount,
  onRefresh,
  onOpenPortfolio,
}: TopBarProps) {
  const { publicKey, connected, disconnect } = useWallet();
  const { setVisible } = useWalletModal();

  const [clockOpen, setClockOpen] = useState(false);
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);

  const dotColor = !marketClock
    ? "bg-[#6B6B76]"
    : marketClock.isUsEquityOpen
      ? "bg-[#2EC971]"
      : marketClock.gapRisk === "MEDIUM"
        ? "bg-[#F5B74C]"
        : "bg-[#FF6B6B]";

  const riskBadgeClass = !marketClock
    ? "text-[#9B9BA6] bg-white/[0.05]"
    : marketClock.gapRisk === "LOW"
      ? "text-[#2EC971] bg-[#2EC971]/12"
      : marketClock.gapRisk === "MEDIUM"
        ? "text-[#F5B74C] bg-[#F5B74C]/12"
        : "text-[#FF6B6B] bg-[#FF6B6B]/12";

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#121214]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Minimalist Wordmark */}
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#AB9FF2] text-[#121214]">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M2.5 5.25H13.5M2.5 10.75H13.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="5.5" cy="5.25" r="1.75" fill="#121214" />
              <circle cx="10.5" cy="10.75" r="1.75" fill="#121214" />
            </svg>
          </div>
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight text-[#F5F5F7]">
              RWA Parity
            </span>
            <span className="hidden md:inline-flex items-center rounded-full bg-[#1C1C1F] border border-white/[0.07] px-2 py-0.5 text-[11px] font-medium text-[#9B9BA6]">
              Solana
            </span>
          </div>
        </div>

        {/* Center: Live US TradFi Market Clock Pill */}
        {marketClock && (
          <div className="relative min-w-0">
            <button
              type="button"
              onClick={() => setClockOpen((v) => !v)}
              className="flex items-center gap-2 rounded-full bg-[#1C1C1F] border border-white/[0.07] px-3.5 py-1.5 text-xs transition-colors hover:bg-[#252529] cursor-pointer max-w-full"
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
              <span className="whitespace-nowrap font-medium text-[#F5F5F7] truncate max-w-[160px] sm:max-w-[220px] lg:max-w-none">
                {marketClock.label}
              </span>
              <span className="hidden lg:inline text-[#6B6B76]">·</span>
              <span className="hidden lg:inline whitespace-nowrap font-mono tabular-nums text-[#9B9BA6]">
                {marketClock.etTimeFormatted}
              </span>
              <span
                className={`hidden md:inline-flex shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${riskBadgeClass}`}
              >
                {marketClock.gapRisk} Gap Risk
              </span>
            </button>

            {clockOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setClockOpen(false)}
                />
                <div className="absolute left-1/2 top-full z-50 mt-2 w-80 -translate-x-1/2 rounded-2xl bg-[#1C1C1F] border border-white/[0.09] p-4 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#F5F5F7]">
                      <Clock className="h-3.5 w-3.5 text-[#AB9FF2]" />
                      TradFi Market Clock
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${riskBadgeClass}`}
                    >
                      {marketClock.gapRisk} Gap Risk
                    </span>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#9B9BA6]">
                    {marketClock.gapRiskNote}
                  </p>
                  <div className="mt-3 flex items-center justify-between rounded-xl bg-[#252529] px-3 py-2 text-xs">
                    <span className="text-[#9B9BA6]">
                      {marketClock.nextEventLabel}
                    </span>
                    <span className="font-mono font-medium tabular-nums text-[#F5F5F7]">
                      in {formatCountdown(marketClock.minutesUntilNextEvent)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Right: Sync Status, Paper Desk & Solana Wallet */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh live CoinGecko + Solana DEX data"
            className="flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-[#1C1C1F] border border-white/[0.07] px-3 py-2 text-xs font-medium text-[#9B9BA6] transition-colors hover:bg-[#252529] hover:text-[#F5F5F7] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 shrink-0 ${refreshing ? "animate-spin text-[#AB9FF2]" : ""}`}
            />
            <span className="hidden lg:inline whitespace-nowrap font-mono tabular-nums">
              {fetchedAt ? formatRelativeTime(fetchedAt) : "Syncing"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenPortfolio("paper")}
            className="flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-[#1C1C1F] border border-white/[0.07] px-3 py-2 text-xs font-medium text-[#F5F5F7] transition-colors hover:bg-[#252529] cursor-pointer"
          >
            <Briefcase className="h-3.5 w-3.5 text-[#AB9FF2]" />
            <span className="hidden sm:inline">Desk</span>
            {openPaperCount > 0 && (
              <span className="rounded-full bg-[#AB9FF2] px-1.5 py-0.2 font-mono text-[10px] font-bold text-[#121214]">
                {openPaperCount}
              </span>
            )}
          </button>

          <div className="relative">
            {connected && publicKey ? (
              <>
                <button
                  type="button"
                  onClick={() => setWalletMenuOpen((v) => !v)}
                  className="flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-[#252529] border border-[#AB9FF2]/40 px-3 py-2 font-mono text-xs font-medium text-[#F5F5F7] transition-colors hover:bg-[#2F2F36] cursor-pointer"
                >
                  <span className="h-2 w-2 rounded-full bg-[#2EC971]" />
                  <span>{shortenAddress(publicKey.toBase58(), 4)}</span>
                </button>

                {walletMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setWalletMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl bg-[#1C1C1F] border border-white/[0.09] p-2 shadow-2xl space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setWalletMenuOpen(false);
                          onOpenPortfolio("wallet");
                        }}
                        className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#F5F5F7] hover:bg-[#252529] cursor-pointer"
                      >
                        <Search className="h-3.5 w-3.5 text-[#AB9FF2]" />
                        Scan My RWA Holdings
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setWalletMenuOpen(false);
                          disconnect();
                        }}
                        className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#FF6B6B] hover:bg-[#FF6B6B]/10 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Disconnect Wallet
                      </button>
                    </div>
                  </>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => setVisible(true)}
                className="flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-[#AB9FF2] px-3.5 py-2 text-xs font-semibold text-[#121214] transition-colors hover:bg-[#BDB3F7] cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span>Connect</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
