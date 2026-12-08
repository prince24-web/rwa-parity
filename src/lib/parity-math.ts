import type { GapRiskLevel } from "./market-clock";

export type SpreadDirection = "premium" | "discount" | "parity";

export interface SpreadMetrics {
  spreadUsd: number;
  spreadPct: number;
  spreadBps: number;
  direction: SpreadDirection;
}

export interface HistoricalSpreadPoint {
  timestamp: number; // UNIX ms
  isoTime: string;
  dexPrice: number;
  refPrice: number;
  spreadBps: number;
  spreadPct: number;
  dexVolumeUsd: number;
}

export interface SpreadStatistics {
  sampleCount: number;
  meanBps: number;
  stdDevBps: number;
  zScore: number | null;
  minBps: number;
  maxBps: number;
  absAvgBps: number;
  reversionRatePct: number | null;
  excursionCount: number;
}

export type RiskSeverity = "info" | "warning" | "danger";

export interface RiskFlag {
  code:
    | "THIN_LIQUIDITY"
    | "LOW_VOLUME"
    | "EXTREME_DISLOCATION"
    | "MARKET_CLOSED_GAP"
    | "STALE_POOL";
  severity: RiskSeverity;
  label: string;
  detail: string;
}

/**
 * Computes the dislocation between Solana DEX price and global RWA reference price.
 * Positive spread = Solana DEX trades at a PREMIUM over reference.
 * Negative spread = Solana DEX trades at a DISCOUNT vs reference.
 */
export function computeSpread(
  dexPrice: number,
  refPrice: number
): SpreadMetrics {
  if (!Number.isFinite(dexPrice) || !Number.isFinite(refPrice) || refPrice <= 0) {
    return { spreadUsd: 0, spreadPct: 0, spreadBps: 0, direction: "parity" };
  }

  const spreadUsd = dexPrice - refPrice;
  const spreadPct = (spreadUsd / refPrice) * 100;
  const spreadBps = spreadPct * 100;

  let direction: SpreadDirection = "parity";
  if (spreadBps >= 10) direction = "premium";
  else if (spreadBps <= -10) direction = "discount";

  return {
    spreadUsd: round(spreadUsd, 4),
    spreadPct: round(spreadPct, 3),
    spreadBps: round(spreadBps, 1),
    direction,
  };
}

/**
 * Aligns Solana DEX hourly OHLCV candles ([tsSec, o, h, l, c, vol])
 * with CoinGecko RWA hourly reference prices ([tsMs, price]).
 */
export function alignHistoricalSeries(
  dexOhlcv: Array<Array<number>>,
  refPrices: Array<Array<number>>,
  maxGapMs = 75 * 60 * 1000
): HistoricalSpreadPoint[] {
  if (!dexOhlcv.length || !refPrices.length) return [];

  const sortedRef = [...refPrices]
    .filter((p) => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[1] > 0)
    .sort((a, b) => a[0] - b[0]);

  if (!sortedRef.length) return [];

  const sortedDex = [...dexOhlcv]
    .filter((c) => c.length >= 6 && Number.isFinite(c[0]) && Number.isFinite(c[4]) && c[4] > 0)
    .sort((a, b) => a[0] - b[0]);

  const points: HistoricalSpreadPoint[] = [];

  for (const candle of sortedDex) {
    const tsMs = candle[0] < 1e12 ? candle[0] * 1000 : candle[0];
    const dexPrice = candle[4]; // close price
    const dexVolumeUsd = candle[5] ?? 0;

    // Binary search nearest reference timestamp
    const nearest = findNearestPrice(sortedRef, tsMs);
    if (!nearest || Math.abs(nearest[0] - tsMs) > maxGapMs) continue;

    const refPrice = nearest[1];
    const { spreadBps, spreadPct } = computeSpread(dexPrice, refPrice);

    // Filter obvious bad-tick outliers (> 25% single-candle glitches)
    if (Math.abs(spreadPct) > 25) continue;

    points.push({
      timestamp: tsMs,
      isoTime: new Date(tsMs).toISOString(),
      dexPrice: round(dexPrice, 4),
      refPrice: round(refPrice, 4),
      spreadBps,
      spreadPct,
      dexVolumeUsd: round(dexVolumeUsd, 2),
    });
  }

  return points;
}

function findNearestPrice(
  sorted: Array<Array<number>>,
  targetMs: number
): Array<number> | null {
  let lo = 0;
  let hi = sorted.length - 1;

  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid][0] < targetMs) lo = mid + 1;
    else hi = mid;
  }

  const candA = sorted[lo];
  const candB = lo > 0 ? sorted[lo - 1] : null;
  if (!candB) return candA;

  return Math.abs(candA[0] - targetMs) <= Math.abs(candB[0] - targetMs)
    ? candA
    : candB;
}

/**
 * Computes rolling spread statistics (mean, stdDev, Z-score) and empirical
 * 24h mean-reversion rate from aligned historical spread points.
 */
export function computeSpreadStats(
  series: HistoricalSpreadPoint[],
  currentSpreadBps: number
): SpreadStatistics {
  if (series.length < 3) {
    return {
      sampleCount: series.length,
      meanBps: 0,
      stdDevBps: 0,
      zScore: null,
      minBps: currentSpreadBps,
      maxBps: currentSpreadBps,
      absAvgBps: Math.abs(currentSpreadBps),
      reversionRatePct: null,
      excursionCount: 0,
    };
  }

  const vals = series.map((p) => p.spreadBps);
  const n = vals.length;
  const mean = vals.reduce((acc, v) => acc + v, 0) / n;
  const variance =
    vals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / Math.max(1, n - 1);
  const stdDev = Math.sqrt(variance);
  const absAvg = vals.reduce((acc, v) => acc + Math.abs(v), 0) / n;

  // Guard against near-zero stdDev blowing up Z-score
  const zScore =
    stdDev >= 3 ? round((currentSpreadBps - mean) / stdDev, 2) : 0;

  // Empirical 24h mean-reversion: count distinct excursions >= 40 bps
  // that return within <= 20 bps (or cross mean) within the next 24 candles.
  const EXCURSION_THRESHOLD_BPS = 40;
  const REVERT_BAND_BPS = 20;
  const LOOKAHEAD_HOURS = 24;

  let excursionCount = 0;
  let revertedCount = 0;
  let inExcursion = false;

  for (let i = 0; i < series.length - 2; i++) {
    const bps = series[i].spreadBps;
    const isExtreme = Math.abs(bps) >= EXCURSION_THRESHOLD_BPS;

    if (isExtreme && !inExcursion) {
      inExcursion = true;
      excursionCount++;
      const sign = Math.sign(bps);
      const end = Math.min(series.length, i + 1 + LOOKAHEAD_HOURS);
      let reverted = false;
      for (let j = i + 1; j < end; j++) {
        const future = series[j].spreadBps;
        if (Math.abs(future) <= REVERT_BAND_BPS || Math.sign(future) !== sign) {
          reverted = true;
          break;
        }
      }
      if (reverted) revertedCount++;
    } else if (!isExtreme) {
      inExcursion = false;
    }
  }

  return {
    sampleCount: n,
    meanBps: round(mean, 1),
    stdDevBps: round(stdDev, 1),
    zScore,
    minBps: round(Math.min(...vals), 1),
    maxBps: round(Math.max(...vals), 1),
    absAvgBps: round(absAvg, 1),
    reversionRatePct:
      excursionCount > 0 ? round((revertedCount / excursionCount) * 100, 0) : null,
    excursionCount,
  };
}

/**
 * Evaluates execution & market-structure risk flags for a Solana RWA token.
 */
export function assessRiskFlags(params: {
  poolLiquidityUsd: number;
  volume24hUsd: number;
  spreadBps: number;
  gapRisk: GapRiskLevel;
  assetType: "stock" | "etf" | "commodity";
}): { flags: RiskFlag[]; liquidityScore: number } {
  const flags: RiskFlag[] = [];

  if (params.poolLiquidityUsd < 50_000) {
    flags.push({
      code: "THIN_LIQUIDITY",
      severity: "danger",
      label: "Thin Pool",
      detail: `Primary Solana DEX pool TVL is $${Math.round(params.poolLiquidityUsd).toLocaleString()} — high slippage risk.`,
    });
  } else if (params.poolLiquidityUsd < 250_000) {
    flags.push({
      code: "THIN_LIQUIDITY",
      severity: "warning",
      label: "Moderate Depth",
      detail: `Pool TVL is $${Math.round(params.poolLiquidityUsd).toLocaleString()} — size trades carefully.`,
    });
  }

  if (params.volume24hUsd < 10_000) {
    flags.push({
      code: "LOW_VOLUME",
      severity: "warning",
      label: "Low 24h Volume",
      detail: `Only $${Math.round(params.volume24hUsd).toLocaleString()} traded onchain in 24h.`,
    });
  }

  if (Math.abs(params.spreadBps) >= 150) {
    flags.push({
      code: "EXTREME_DISLOCATION",
      severity: "danger",
      label: "Wide Dislocation",
      detail: `${params.spreadBps > 0 ? "+" : ""}${params.spreadBps} bps vs. reference — verify issuer/oracle status before trading.`,
    });
  }

  if (
    (params.assetType === "stock" || params.assetType === "etf") &&
    params.gapRisk === "HIGH"
  ) {
    flags.push({
      code: "MARKET_CLOSED_GAP",
      severity: "info",
      label: "US Market Closed",
      detail:
        "TradFi reference is paused; spreads may gap at the next NYSE/NASDAQ open.",
    });
  }

  // Compute 0-100 liquidity health score (log-scaled TVL + volume)
  const tvlScore =
    params.poolLiquidityUsd > 0
      ? Math.min(60, Math.max(0, (Math.log10(params.poolLiquidityUsd) - 3) * 18))
      : 0;
  const volScore =
    params.volume24hUsd > 0
      ? Math.min(40, Math.max(0, (Math.log10(params.volume24hUsd) - 2.5) * 11))
      : 0;

  return {
    flags,
    liquidityScore: Math.round(tvlScore + volScore),
  };
}

function round(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}
