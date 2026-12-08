import type { ParityBoardAsset } from "./rwa-engine";
import type { QuoteSource, TradeSide } from "./solana-execution";

export const STARTING_PAPER_USDC = 10_000;
const STORAGE_KEY = "rwa_parity_paper_portfolio_v1";

export interface PaperPosition {
  id: string;
  rwaId: string;
  symbol: string;
  tokenSymbol: string;
  issuer: string;
  mint: string;
  side: TradeSide;
  notionalUsd: number;
  quantityTokens: number;
  entryEffectivePriceUsd: number;
  entryReferencePriceUsd: number;
  entrySpreadBps: number;
  entryNetEdgeBps: number;
  feePaidUsd: number;
  quoteSource: QuoteSource;
  openedAt: string;
  status: "open" | "closed";
  closedAt?: string;
  exitDexPriceUsd?: number;
  exitSpreadBps?: number;
  realizedPnlUsd?: number;
}

export interface PaperPortfolioState {
  usdcBalance: number;
  positions: PaperPosition[];
}

export interface MarkedPaperPosition extends PaperPosition {
  currentDexPriceUsd: number;
  currentReferencePriceUsd: number;
  currentSpreadBps: number;
  unrealizedPnlUsd: number;
  unrealizedPnlPct: number;
  spreadDeltaBps: number;
  converged: boolean;
}

export function createInitialPortfolio(): PaperPortfolioState {
  return {
    usdcBalance: STARTING_PAPER_USDC,
    positions: [],
  };
}

export function loadPaperPortfolio(): PaperPortfolioState {
  if (typeof window === "undefined") return createInitialPortfolio();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialPortfolio();
    const parsed = JSON.parse(raw) as PaperPortfolioState;
    if (
      typeof parsed?.usdcBalance === "number" &&
      Array.isArray(parsed?.positions)
    ) {
      return parsed;
    }
    return createInitialPortfolio();
  } catch {
    return createInitialPortfolio();
  }
}

export function savePaperPortfolio(state: PaperPortfolioState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function openPaperPosition(
  state: PaperPortfolioState,
  input: Omit<PaperPosition, "id" | "openedAt" | "status">
): { next: PaperPortfolioState; error?: string } {
  if (input.notionalUsd <= 0) {
    return { next: state, error: "Trade size must be greater than $0." };
  }
  if (input.notionalUsd > state.usdcBalance) {
    return {
      next: state,
      error: `Insufficient virtual USDC ($${state.usdcBalance.toFixed(2)} available).`,
    };
  }

  const pos: PaperPosition = {
    ...input,
    id: `paper_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    openedAt: new Date().toISOString(),
    status: "open",
  };

  const next: PaperPortfolioState = {
    usdcBalance: Math.round((state.usdcBalance - input.notionalUsd) * 100) / 100,
    positions: [pos, ...state.positions],
  };

  savePaperPortfolio(next);
  return { next };
}

export function markOpenPosition(
  pos: PaperPosition,
  assets: ParityBoardAsset[]
): MarkedPaperPosition {
  const asset = assets.find((a) => a.rwaId === pos.rwaId);
  const issuer = asset?.solanaIssuers.find((i) => i.solanaMint === pos.mint);

  const currentDexPriceUsd =
    issuer?.dexPriceUsd ?? asset?.dexPriceUsd ?? pos.entryEffectivePriceUsd;
  const currentReferencePriceUsd =
    asset?.referencePriceUsd ?? pos.entryReferencePriceUsd;
  const currentSpreadBps =
    issuer?.spreadBps ?? asset?.spreadBps ?? pos.entrySpreadBps;

  // For BUY (long RWA on Solana): profit when Solana DEX price rises above entry
  // For SELL (short RWA premium on Solana): profit when Solana DEX price drops below entry
  const rawPnl =
    pos.side === "buy"
      ? (currentDexPriceUsd - pos.entryEffectivePriceUsd) * pos.quantityTokens
      : (pos.entryEffectivePriceUsd - currentDexPriceUsd) * pos.quantityTokens;

  const unrealizedPnlUsd = Math.round(rawPnl * 100) / 100;
  const unrealizedPnlPct =
    pos.notionalUsd > 0
      ? Math.round((unrealizedPnlUsd / pos.notionalUsd) * 10000) / 100
      : 0;

  // Convergence check: did |spread| shrink toward 0 bps since entry?
  const spreadDeltaBps =
    Math.round((currentSpreadBps - pos.entrySpreadBps) * 10) / 10;
  const converged = Math.abs(currentSpreadBps) < Math.abs(pos.entrySpreadBps);

  return {
    ...pos,
    currentDexPriceUsd,
    currentReferencePriceUsd,
    currentSpreadBps,
    unrealizedPnlUsd,
    unrealizedPnlPct,
    spreadDeltaBps,
    converged,
  };
}

export function closePaperPosition(
  state: PaperPortfolioState,
  positionId: string,
  assets: ParityBoardAsset[]
): PaperPortfolioState {
  const target = state.positions.find(
    (p) => p.id === positionId && p.status === "open"
  );
  if (!target) return state;

  const marked = markOpenPosition(target, assets);
  const returnedCollateral = Math.max(
    0,
    target.notionalUsd + marked.unrealizedPnlUsd
  );

  const next: PaperPortfolioState = {
    usdcBalance: Math.round((state.usdcBalance + returnedCollateral) * 100) / 100,
    positions: state.positions.map((p) =>
      p.id === positionId
        ? {
            ...p,
            status: "closed",
            closedAt: new Date().toISOString(),
            exitDexPriceUsd: marked.currentDexPriceUsd,
            exitSpreadBps: marked.currentSpreadBps,
            realizedPnlUsd: marked.unrealizedPnlUsd,
          }
        : p
    ),
  };

  savePaperPortfolio(next);
  return next;
}

export function resetPaperPortfolio(): PaperPortfolioState {
  const fresh = createInitialPortfolio();
  savePaperPortfolio(fresh);
  return fresh;
}
