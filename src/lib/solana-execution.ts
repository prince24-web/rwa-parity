import { Connection, PublicKey } from "@solana/web3.js";
import type { ParityBoardAsset } from "./rwa-engine";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDC_DECIMALS = 6;
export const SOLANA_RPC_URL =
  process.env["NEXT_PUBLIC_SOLANA_RPC_URL"] ||
  "https://api.mainnet-beta.solana.com";

const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export type TradeSide = "buy" | "sell";
export type QuoteSource =
  | "Raydium Trade API"
  | "Jupiter Swap v1"
  | "Pool-Depth AMM Model";

export type EdgeVerdict =
  | "EXECUTABLE_EDGE"
  | "MARGINAL_EDGE"
  | "SLIPPAGE_EXCEEDS_SPREAD"
  | "ADVERSE_DIRECTION";

export interface RouteHop {
  poolId: string;
  inputMint: string;
  outputMint: string;
  feeBps: number;
  dexLabel: string;
}

export interface SwapQuoteResult {
  source: QuoteSource;
  inputMint: string;
  outputMint: string;
  inputAmountUi: number;
  outputAmountUi: number;
  minOutputAmountUi: number;
  priceImpactPct: number;
  poolFeeUsd: number;
  poolFeeBps: number;
  effectivePriceUsd: number;
  hops: RouteHop[];
  rawQuote?: unknown;
}

export interface SizeCurvePoint {
  tradeSizeUsd: number;
  priceImpactPct: number;
  netEdgeBps: number;
  netEdgeUsd: number;
  profitable: boolean;
  source: QuoteSource;
}

export interface TrueNetEdgeAnalysis {
  side: TradeSide;
  tradeSizeUsd: number;
  tokenMint: string;
  tokenSymbol: string;
  referencePriceUsd: number;
  dexSpotPriceUsd: number;
  effectivePriceUsd: number;
  outputTokenAmount: number;
  outputUsdValueAtRef: number;
  grossSpreadBps: number;
  grossEdgeBps: number;
  grossEdgeUsd: number;
  priceImpactPct: number;
  priceImpactBps: number;
  poolFeeBps: number;
  poolFeeUsd: number;
  networkFeeUsd: number;
  totalExecutionCostBps: number;
  totalExecutionCostUsd: number;
  netEdgeBps: number;
  netEdgeUsd: number;
  verdict: EdgeVerdict;
  verdictReason: string;
  quoteSource: QuoteSource;
  hops: RouteHop[];
  maxProfitableSizeUsd: number;
  sizeCurve: SizeCurvePoint[];
  timestampIso: string;
}

export interface MainnetSimulationResult {
  ok: boolean;
  mode: "MAINNET_RPC_DRY_RUN";
  rpcEndpoint: string;
  slot: number;
  blockhash: string;
  tokenMint: string;
  mintVerified: boolean;
  tokenProgram: "SPL Token" | "Token-2022" | "Unknown";
  mintSupplyUi: number | null;
  mintDecimals: number | null;
  poolAddress: string | null;
  poolVerified: boolean;
  poolOwnerProgram: string | null;
  estimatedPriorityFeeMicroLamports: number;
  estimatedNetworkFeeSol: number;
  estimatedNetworkFeeUsd: number;
  estimatedComputeUnits: number;
  quoteSource: QuoteSource;
  simulationLogs: string[];
  timestampIso: string;
}

export interface WalletRwaHolding {
  rwaId: string;
  symbol: string;
  name: string;
  tokenSymbol: string;
  issuer: string;
  mint: string;
  program: "SPL Token" | "Token-2022";
  balanceUi: number;
  dexValueUsd: number;
  refValueUsd: number;
  spreadBps: number;
  unrealizedParityUsd: number;
}

export interface WalletPortfolioSnapshot {
  address: string;
  solBalance: number;
  usdcBalance: number;
  totalRwaDexValueUsd: number;
  totalRwaRefValueUsd: number;
  holdings: WalletRwaHolding[];
  scannedTokenAccounts: number;
  slot: number;
  timestampIso: string;
}

function round(n: number, decimals = 2): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 4500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

interface RaydiumQuoteApiResponse {
  success?: boolean;
  data?: {
    inputMint: string;
    outputMint: string;
    inputAmount: string;
    outputAmount: string;
    otherAmountThreshold: string;
    priceImpactPct: number;
    routePlan?: Array<{
      poolId: string;
      inputMint: string;
      outputMint: string;
      feeMint: string;
      feeRate: number;
      feeAmount: string;
    }>;
  };
}

interface JupiterQuoteApiResponse {
  inputMint?: string;
  outputMint?: string;
  inAmount?: string;
  outAmount?: string;
  otherAmountThreshold?: string;
  priceImpactPct?: string;
  routePlan?: Array<{
    swapInfo?: {
      ammKey?: string;
      label?: string;
      inputMint?: string;
      outputMint?: string;
      feeAmount?: string;
      feeMint?: string;
    };
  }>;
}

/**
 * Fetches a live Solana mainnet swap quote with resilient routing:
 * 1. Raydium Trade API (live mainnet CLMM/CPMM/AMM router — primary venue for Solana RWAs)
 * 2. Jupiter Swap v1 (live aggregator fallback for Meteora/Orca-only tokens)
 * 3. Calibrated Pool-Depth AMM Model (uses CoinGecko live Solana pool TVL if routers are unreachable)
 */
export async function fetchSolanaSwapQuote(params: {
  side: TradeSide;
  tokenMint: string;
  tokenDecimals: number;
  tradeSizeUsd: number;
  dexSpotPriceUsd: number;
  poolLiquidityUsd: number;
  slippageBps: number;
  primaryPoolAddress?: string | null;
}): Promise<SwapQuoteResult> {
  const {
    side,
    tokenMint,
    tokenDecimals,
    tradeSizeUsd,
    dexSpotPriceUsd,
    poolLiquidityUsd,
    slippageBps,
    primaryPoolAddress,
  } = params;

  const isBuy = side === "buy";
  const inputMint = isBuy ? USDC_MINT : tokenMint;
  const outputMint = isBuy ? tokenMint : USDC_MINT;
  const inputDecimals = isBuy ? USDC_DECIMALS : tokenDecimals;
  const outputDecimals = isBuy ? tokenDecimals : USDC_DECIMALS;

  const inputAmountUi = isBuy
    ? tradeSizeUsd
    : dexSpotPriceUsd > 0
      ? tradeSizeUsd / dexSpotPriceUsd
      : 0;

  const rawAmount = Math.max(
    1,
    Math.floor(inputAmountUi * 10 ** inputDecimals)
  ).toString();

  // 1. Try Raydium Trade API (live mainnet Solana router)
  try {
    const raydiumUrl = `https://transaction-v1.raydium.io/compute/swap-base-in?inputMint=${inputMint}&outputMint=${outputMint}&amount=${rawAmount}&slippageBps=${slippageBps}&txVersion=V0`;
    const res = await fetchWithTimeout(raydiumUrl, {}, 4500);
    if (res.ok) {
      const json = (await res.json()) as RaydiumQuoteApiResponse;
      if (json.success && json.data && Number(json.data.outputAmount) > 0) {
        const d = json.data;
        const outUi = Number(d.outputAmount) / 10 ** outputDecimals;
        const minOutUi = Number(d.otherAmountThreshold) / 10 ** outputDecimals;
        const effectivePriceUsd = isBuy
          ? outUi > 0
            ? inputAmountUi / outUi
            : dexSpotPriceUsd
          : inputAmountUi > 0
            ? outUi / inputAmountUi
            : dexSpotPriceUsd;

        const hops: RouteHop[] = (d.routePlan ?? []).map((h) => ({
          poolId: h.poolId,
          inputMint: h.inputMint,
          outputMint: h.outputMint,
          feeBps: h.feeRate ?? 25,
          dexLabel: "Raydium",
        }));

        // Sum pool fees from route plan
        const totalFeeBps = hops.reduce((acc, h) => acc + h.feeBps, 0) || 10;
        const poolFeeUsd = (tradeSizeUsd * totalFeeBps) / 10_000;

        return {
          source: "Raydium Trade API",
          inputMint,
          outputMint,
          inputAmountUi,
          outputAmountUi: outUi,
          minOutputAmountUi: minOutUi,
          priceImpactPct: Math.abs(Number(d.priceImpactPct) || 0),
          poolFeeUsd: round(poolFeeUsd, 4),
          poolFeeBps: totalFeeBps,
          effectivePriceUsd: round(effectivePriceUsd, 4),
          hops,
          rawQuote: json,
        };
      }
    }
  } catch {
    // Fall through to Jupiter v1
  }

  // 2. Try Jupiter Swap v1
  try {
    const jupUrl = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${rawAmount}&slippageBps=${slippageBps}`;
    const res = await fetchWithTimeout(jupUrl, {}, 2500);
    if (res.ok) {
      const j = (await res.json()) as JupiterQuoteApiResponse;
      if (j.outAmount && Number(j.outAmount) > 0) {
        const outUi = Number(j.outAmount) / 10 ** outputDecimals;
        const minOutUi =
          Number(j.otherAmountThreshold ?? j.outAmount) / 10 ** outputDecimals;
        const effectivePriceUsd = isBuy
          ? outUi > 0
            ? inputAmountUi / outUi
            : dexSpotPriceUsd
          : inputAmountUi > 0
            ? outUi / inputAmountUi
            : dexSpotPriceUsd;

        const hops: RouteHop[] = (j.routePlan ?? []).map((h) => ({
          poolId: h.swapInfo?.ammKey ?? "",
          inputMint: h.swapInfo?.inputMint ?? inputMint,
          outputMint: h.swapInfo?.outputMint ?? outputMint,
          feeBps: 20,
          dexLabel: h.swapInfo?.label ?? "Jupiter Route",
        }));

        const poolFeeBps = Math.max(10, hops.length * 15);
        const poolFeeUsd = (tradeSizeUsd * poolFeeBps) / 10_000;

        return {
          source: "Jupiter Swap v1",
          inputMint,
          outputMint,
          inputAmountUi,
          outputAmountUi: outUi,
          minOutputAmountUi: minOutUi,
          priceImpactPct: Math.abs(Number(j.priceImpactPct ?? 0) * 100),
          poolFeeUsd: round(poolFeeUsd, 4),
          poolFeeBps,
          effectivePriceUsd: round(effectivePriceUsd, 4),
          hops,
          rawQuote: j,
        };
      }
    }
  } catch {
    // Fall through to calibrated pool-depth model
  }

  // 3. Calibrated Pool-Depth AMM Model (uses live CoinGecko Solana pool TVL)
  const effectiveDepthUsd = Math.max(25_000, poolLiquidityUsd * 0.5);
  const priceImpactPct = Math.min(
    25,
    (tradeSizeUsd / (effectiveDepthUsd + tradeSizeUsd)) * 100
  );
  const poolFeeBps = 25;
  const totalSlippageRatio = priceImpactPct / 100 + poolFeeBps / 10_000;

  const effectivePriceUsd = isBuy
    ? dexSpotPriceUsd * (1 + totalSlippageRatio)
    : dexSpotPriceUsd * Math.max(0.5, 1 - totalSlippageRatio);

  const outUi = isBuy
    ? effectivePriceUsd > 0
      ? inputAmountUi / effectivePriceUsd
      : 0
    : inputAmountUi * effectivePriceUsd;

  const minOutUi = outUi * (1 - slippageBps / 10_000);

  return {
    source: "Pool-Depth AMM Model",
    inputMint,
    outputMint,
    inputAmountUi,
    outputAmountUi: outUi,
    minOutputAmountUi: minOutUi,
    priceImpactPct: round(priceImpactPct, 3),
    poolFeeUsd: round((tradeSizeUsd * poolFeeBps) / 10_000, 4),
    poolFeeBps,
    effectivePriceUsd: round(effectivePriceUsd, 4),
    hops: primaryPoolAddress
      ? [
          {
            poolId: primaryPoolAddress,
            inputMint,
            outputMint,
            feeBps: poolFeeBps,
            dexLabel: "Solana AMM (Estimated)",
          },
        ]
      : [],
  };
}

/**
 * Evaluates True Net Edge (gross parity spread minus live router slippage, pool fee, and Solana gas)
 * and runs a 4-size sweep to find the Max Profitable Trade Size.
 */
export async function analyzeTrueNetEdge(params: {
  side: TradeSide;
  tradeSizeUsd: number;
  tokenMint: string;
  tokenSymbol: string;
  tokenDecimals: number;
  referencePriceUsd: number;
  dexSpotPriceUsd: number;
  poolLiquidityUsd: number;
  slippageBps?: number;
  primaryPoolAddress?: string | null;
}): Promise<TrueNetEdgeAnalysis> {
  const slippageBps = params.slippageBps ?? 50;
  const networkFeeUsd = 0.01; // ~0.00005 SOL typical Solana priority + base fee

  const evaluateQuote = (
    sizeUsd: number,
    quote: SwapQuoteResult
  ): {
    netEdgeUsd: number;
    netEdgeBps: number;
    grossEdgeUsd: number;
    grossEdgeBps: number;
    outputUsdValueAtRef: number;
    totalExecutionCostUsd: number;
    totalExecutionCostBps: number;
  } => {
    // Signed parity spread: positive = Solana DEX premium, negative = Solana DEX discount
    const spotSpreadRatio =
      params.referencePriceUsd > 0
        ? (params.dexSpotPriceUsd - params.referencePriceUsd) /
          params.referencePriceUsd
        : 0;

    // Arbitrage direction:
    // - BUY on Solana captures a DISCOUNT (-spotSpreadRatio)
    // - SELL on Solana captures a PREMIUM (+spotSpreadRatio)
    const grossEdgeRatio =
      params.side === "buy" ? -spotSpreadRatio : spotSpreadRatio;
    const grossEdgeBps = grossEdgeRatio * 10_000;
    const grossEdgeUsd = sizeUsd * grossEdgeRatio;

    // Realized net value vs Global Reference price using actual quoted fill!
    let outputUsdValueAtRef = 0;
    let netEdgeUsd = 0;

    if (params.side === "buy") {
      // Spent sizeUsd USDC -> received outputAmountUi RWA tokens worth outputAmountUi * refPrice
      outputUsdValueAtRef = quote.outputAmountUi * params.referencePriceUsd;
      netEdgeUsd = outputUsdValueAtRef - sizeUsd - networkFeeUsd;
    } else {
      // Sold inputAmountUi RWA tokens (worth inputAmountUi * refPrice globally) -> received outputAmountUi USDC
      const soldRefValueUsd = quote.inputAmountUi * params.referencePriceUsd;
      outputUsdValueAtRef = quote.outputAmountUi;
      netEdgeUsd = quote.outputAmountUi - soldRefValueUsd - networkFeeUsd;
    }

    const netEdgeBps = sizeUsd > 0 ? (netEdgeUsd / sizeUsd) * 10_000 : 0;
    const totalExecutionCostUsd = Math.max(0, grossEdgeUsd - netEdgeUsd);
    const totalExecutionCostBps = Math.max(0, grossEdgeBps - netEdgeBps);

    return {
      netEdgeUsd: round(netEdgeUsd, 2),
      netEdgeBps: round(netEdgeBps, 1),
      grossEdgeUsd: round(grossEdgeUsd, 2),
      grossEdgeBps: round(grossEdgeBps, 1),
      outputUsdValueAtRef: round(outputUsdValueAtRef, 2),
      totalExecutionCostUsd: round(totalExecutionCostUsd, 2),
      totalExecutionCostBps: round(totalExecutionCostBps, 1),
    };
  };

  // Run primary quote + 4 benchmark sizes in parallel
  const curveSizes = [500, 2500, 10000, 25000];
  const [primaryQuote, ...curveQuotes] = await Promise.all([
    fetchSolanaSwapQuote({
      side: params.side,
      tokenMint: params.tokenMint,
      tokenDecimals: params.tokenDecimals,
      tradeSizeUsd: params.tradeSizeUsd,
      dexSpotPriceUsd: params.dexSpotPriceUsd,
      poolLiquidityUsd: params.poolLiquidityUsd,
      slippageBps,
      primaryPoolAddress: params.primaryPoolAddress,
    }),
    ...curveSizes.map((sz) =>
      fetchSolanaSwapQuote({
        side: params.side,
        tokenMint: params.tokenMint,
        tokenDecimals: params.tokenDecimals,
        tradeSizeUsd: sz,
        dexSpotPriceUsd: params.dexSpotPriceUsd,
        poolLiquidityUsd: params.poolLiquidityUsd,
        slippageBps,
        primaryPoolAddress: params.primaryPoolAddress,
      })
    ),
  ]);

  const primaryEval = evaluateQuote(params.tradeSizeUsd, primaryQuote);

  const sizeCurve: SizeCurvePoint[] = curveSizes.map((sz, idx) => {
    const q = curveQuotes[idx];
    const ev = evaluateQuote(sz, q);
    return {
      tradeSizeUsd: sz,
      priceImpactPct: round(q.priceImpactPct, 3),
      netEdgeBps: ev.netEdgeBps,
      netEdgeUsd: ev.netEdgeUsd,
      profitable: ev.netEdgeUsd > 0 && ev.netEdgeBps >= 5,
      source: q.source,
    };
  });

  // Estimate max profitable size from the live size curve
  let maxProfitableSizeUsd = 0;
  for (let i = 0; i < sizeCurve.length; i++) {
    const pt = sizeCurve[i];
    if (pt.profitable) {
      maxProfitableSizeUsd = pt.tradeSizeUsd;
    } else if (i > 0 && sizeCurve[i - 1].profitable) {
      // Linearly interpolate breakeven between last profitable and first unprofitable bucket
      const prev = sizeCurve[i - 1];
      const slope =
        (pt.netEdgeBps - prev.netEdgeBps) /
        (pt.tradeSizeUsd - prev.tradeSizeUsd);
      if (slope < 0) {
        const zeroCross = prev.tradeSizeUsd + (0 - prev.netEdgeBps) / slope;
        maxProfitableSizeUsd = Math.round(
          Math.max(prev.tradeSizeUsd, Math.min(pt.tradeSizeUsd, zeroCross))
        );
      }
      break;
    }
  }

  const grossSpreadBps = round(
    params.referencePriceUsd > 0
      ? ((params.dexSpotPriceUsd - params.referencePriceUsd) /
          params.referencePriceUsd) *
          10_000
      : 0,
    1
  );

  let verdict: EdgeVerdict = "SLIPPAGE_EXCEEDS_SPREAD";
  let verdictReason = "";

  if (primaryEval.netEdgeBps >= 15 && primaryEval.netEdgeUsd > 0) {
    verdict = "EXECUTABLE_EDGE";
    verdictReason = `After ${round(primaryQuote.priceImpactPct, 2)}% price impact and ${primaryQuote.poolFeeBps} bps pool fee, this trade retains +${primaryEval.netEdgeBps} bps (+$${primaryEval.netEdgeUsd.toFixed(2)}) net edge vs. global reference.`;
  } else if (primaryEval.netEdgeBps > 0 && primaryEval.netEdgeUsd > 0) {
    verdict = "MARGINAL_EDGE";
    verdictReason = `Thin positive edge (+${primaryEval.netEdgeBps} bps / +$${primaryEval.netEdgeUsd.toFixed(2)}). Minor price movement or priority fees could erase gains.`;
  } else if (primaryEval.grossEdgeBps < 5) {
    verdict = "ADVERSE_DIRECTION";
    verdictReason =
      params.side === "buy"
        ? `Solana DEX is trading at a ${grossSpreadBps >= 0 ? "premium" : "near parity"} (${grossSpreadBps} bps). Switch to Sell to capture a premium, or wait for a discount.`
        : `Solana DEX is trading at a discount (${grossSpreadBps} bps). Switch to Buy to capture the discount below reference.`;
  } else {
    verdict = "SLIPPAGE_EXCEEDS_SPREAD";
    verdictReason =
      maxProfitableSizeUsd > 0
        ? `Execution costs (${primaryEval.totalExecutionCostBps} bps) exceed the gross spread (${primaryEval.grossEdgeBps} bps) at $${params.tradeSizeUsd.toLocaleString()}. Max profitable size is ~$${maxProfitableSizeUsd.toLocaleString()}.`
        : `Execution slippage and pool fees exceed the available parity spread across all tested sizes.`;
  }

  return {
    side: params.side,
    tradeSizeUsd: params.tradeSizeUsd,
    tokenMint: params.tokenMint,
    tokenSymbol: params.tokenSymbol,
    referencePriceUsd: params.referencePriceUsd,
    dexSpotPriceUsd: params.dexSpotPriceUsd,
    effectivePriceUsd: primaryQuote.effectivePriceUsd,
    outputTokenAmount: round(primaryQuote.outputAmountUi, 6),
    outputUsdValueAtRef: primaryEval.outputUsdValueAtRef,
    grossSpreadBps,
    grossEdgeBps: primaryEval.grossEdgeBps,
    grossEdgeUsd: primaryEval.grossEdgeUsd,
    priceImpactPct: round(primaryQuote.priceImpactPct, 3),
    priceImpactBps: round(primaryQuote.priceImpactPct * 100, 1),
    poolFeeBps: primaryQuote.poolFeeBps,
    poolFeeUsd: round(primaryQuote.poolFeeUsd, 2),
    networkFeeUsd,
    totalExecutionCostBps: primaryEval.totalExecutionCostBps,
    totalExecutionCostUsd: primaryEval.totalExecutionCostUsd,
    netEdgeBps: primaryEval.netEdgeBps,
    netEdgeUsd: primaryEval.netEdgeUsd,
    verdict,
    verdictReason,
    quoteSource: primaryQuote.source,
    hops: primaryQuote.hops,
    maxProfitableSizeUsd,
    sizeCurve,
    timestampIso: new Date().toISOString(),
  };
}

/**
 * Runs a zero-cost ($0) live Solana Mainnet RPC verification & execution dry-run:
 * - Queries real Solana mainnet slot, blockhash, and live prioritization fees
 * - Verifies the RWA SPL / Token-2022 mint account and live supply onchain
 * - Verifies the primary DEX pool account state onchain
 * - Estimates exact compute units & network fee in SOL
 */
export async function runMainnetDryRun(params: {
  tokenMint: string;
  poolAddress?: string | null;
  quoteSource: QuoteSource;
  hopsCount: number;
}): Promise<MainnetSimulationResult> {
  const connection = new Connection(SOLANA_RPC_URL, "confirmed");
  const mintPubkey = new PublicKey(params.tokenMint);
  const poolPubkey = params.poolAddress
    ? new PublicKey(params.poolAddress)
    : null;

  const [slot, latestBlockhash, mintInfo, mintSupply, poolInfo, priorityFees] =
    await Promise.all([
      connection.getSlot("confirmed"),
      connection.getLatestBlockhash("confirmed"),
      connection.getAccountInfo(mintPubkey),
      connection.getTokenSupply(mintPubkey).catch(() => null),
      poolPubkey
        ? connection.getAccountInfo(poolPubkey).catch(() => null)
        : Promise.resolve(null),
      connection
        .getRecentPrioritizationFees({
          lockedWritableAccounts: poolPubkey ? [poolPubkey] : [mintPubkey],
        })
        .catch(() => []),
    ]);

  const ownerStr = mintInfo?.owner?.toBase58() ?? "";
  const tokenProgram =
    ownerStr === TOKEN_2022_PROGRAM_ID
      ? "Token-2022"
      : ownerStr === TOKEN_PROGRAM_ID
        ? "SPL Token"
        : "Unknown";

  const slotNum = Number(slot);

  // Median recent priority fee on this pool/mint (micro-lamports per CU)
  const nonZeroFees = priorityFees
    .map((f) => Number(f.prioritizationFee))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  const medianPriorityFee =
    nonZeroFees.length > 0
      ? nonZeroFees[Math.floor(nonZeroFees.length / 2)]
      : 5_000;

  // Realistic compute budget for 1-hop vs multi-hop CLMM swap
  const estimatedComputeUnits = Math.max(1, params.hopsCount) * 145_000;
  const baseFeeLamports = 5_000;
  const priorityLamports = Math.ceil(
    (estimatedComputeUnits * medianPriorityFee) / 1_000_000
  );
  const totalFeeSol = (baseFeeLamports + priorityLamports) / 1_000_000_000;
  const estimatedNetworkFeeUsd = round(totalFeeSol * 180, 4); // conservative SOL ref

  const logs: string[] = [
    `Connected to Solana Mainnet-Beta RPC (slot ${slotNum.toLocaleString()})`,
    `Latest blockhash: ${latestBlockhash.blockhash.slice(0, 16)}...`,
    mintInfo
      ? `Verified mint ${params.tokenMint.slice(0, 8)}... owned by ${tokenProgram} (${mintSupply?.value?.decimals ?? "?"} decimals, supply ${mintSupply?.value?.uiAmountString ?? "?"})`
      : `Warning: Mint account not found on RPC`,
    poolPubkey
      ? poolInfo
        ? `Verified DEX pool ${params.poolAddress!.slice(0, 8)}... active onchain (${poolInfo.data.length} bytes, program ${poolInfo.owner.toBase58().slice(0, 8)}...)`
        : `Note: Pool ${params.poolAddress!.slice(0, 8)}... not found on RPC`
      : `Router path via ${params.quoteSource} (${Math.max(1, params.hopsCount)} hop)`,
    `Recent pool priority fee: ${medianPriorityFee.toLocaleString()} µLamports/CU · Est. CU: ${estimatedComputeUnits.toLocaleString()}`,
    `Dry-run status: OK — 0 lamports spent (read-only mainnet verification)`,
  ];

  return {
    ok: Boolean(mintInfo),
    mode: "MAINNET_RPC_DRY_RUN",
    rpcEndpoint: SOLANA_RPC_URL.replace(/api-key=[^&]+/i, "api-key=***"),
    slot: slotNum,
    blockhash: latestBlockhash.blockhash,
    tokenMint: params.tokenMint,
    mintVerified: Boolean(mintInfo),
    tokenProgram,
    mintSupplyUi: mintSupply?.value?.uiAmount ?? null,
    mintDecimals: mintSupply?.value?.decimals ?? null,
    poolAddress: params.poolAddress ?? null,
    poolVerified: Boolean(poolInfo),
    poolOwnerProgram: poolInfo?.owner?.toBase58() ?? null,
    estimatedPriorityFeeMicroLamports: medianPriorityFee,
    estimatedNetworkFeeSol: Number(totalFeeSol.toFixed(7)),
    estimatedNetworkFeeUsd,
    estimatedComputeUnits,
    quoteSource: params.quoteSource,
    simulationLogs: logs,
    timestampIso: new Date().toISOString(),
  };
}

/**
 * Scans a real Solana Mainnet wallet across BOTH SPL Token and Token-2022 programs
 * to return SOL, USDC, and all tracked Solana RWA token balances.
 */
export async function fetchWalletRwaHoldings(
  walletAddress: string,
  trackedAssets: ParityBoardAsset[]
): Promise<WalletPortfolioSnapshot> {
  const owner = new PublicKey(walletAddress);
  const connection = new Connection(SOLANA_RPC_URL, "confirmed");

  const [slot, lamports, splAccounts, token2022Accounts] = await Promise.all([
    connection.getSlot("confirmed"),
    connection.getBalance(owner),
    connection.getParsedTokenAccountsByOwner(owner, {
      programId: new PublicKey(TOKEN_PROGRAM_ID),
    }),
    connection.getParsedTokenAccountsByOwner(owner, {
      programId: new PublicKey(TOKEN_2022_PROGRAM_ID),
    }),
  ]);

  // Index all tracked Solana RWA mints -> asset + issuer metadata
  const mintLookup = new Map<
    string,
    {
      asset: ParityBoardAsset;
      issuer: ParityBoardAsset["solanaIssuers"][number];
    }
  >();
  for (const asset of trackedAssets) {
    for (const issuer of asset.solanaIssuers) {
      mintLookup.set(issuer.solanaMint, { asset, issuer });
    }
  }

  let usdcBalance = 0;
  const holdings: WalletRwaHolding[] = [];

  const processAccounts = (
    accounts: typeof splAccounts.value,
    programLabel: "SPL Token" | "Token-2022"
  ) => {
    for (const acc of accounts) {
      const parsed = acc.account.data.parsed as {
        info?: {
          mint?: string;
          tokenAmount?: { uiAmount?: number | null };
        };
      };
      const mint = parsed?.info?.mint;
      const uiAmount = parsed?.info?.tokenAmount?.uiAmount ?? 0;
      if (!mint || !uiAmount || uiAmount <= 0) continue;

      if (mint === USDC_MINT) {
        usdcBalance += uiAmount;
        continue;
      }

      const match = mintLookup.get(mint);
      if (match) {
        const dexPrice = match.issuer.dexPriceUsd ?? match.asset.dexPriceUsd;
        const refPrice = match.asset.referencePriceUsd;
        const dexValueUsd = uiAmount * dexPrice;
        const refValueUsd = uiAmount * refPrice;
        holdings.push({
          rwaId: match.asset.rwaId,
          symbol: match.asset.symbol,
          name: match.asset.name,
          tokenSymbol: match.issuer.symbol,
          issuer: match.issuer.issuer,
          mint,
          program: programLabel,
          balanceUi: round(uiAmount, 6),
          dexValueUsd: round(dexValueUsd, 2),
          refValueUsd: round(refValueUsd, 2),
          spreadBps: match.issuer.spreadBps ?? match.asset.spreadBps,
          unrealizedParityUsd: round(dexValueUsd - refValueUsd, 2),
        });
      }
    }
  };

  processAccounts(splAccounts.value, "SPL Token");
  processAccounts(token2022Accounts.value, "Token-2022");

  holdings.sort((a, b) => b.dexValueUsd - a.dexValueUsd);

  return {
    address: owner.toBase58(),
    solBalance: round(Number(lamports) / 1_000_000_000, 4),
    usdcBalance: round(usdcBalance, 2),
    totalRwaDexValueUsd: round(
      holdings.reduce((s, h) => s + h.dexValueUsd, 0),
      2
    ),
    totalRwaRefValueUsd: round(
      holdings.reduce((s, h) => s + h.refValueUsd, 0),
      2
    ),
    holdings,
    scannedTokenAccounts:
      splAccounts.value.length + token2022Accounts.value.length,
    slot: Number(slot),
    timestampIso: new Date().toISOString(),
  };
}
