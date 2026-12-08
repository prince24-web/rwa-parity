import { cachedFetch, getCoingeckoClient } from "./coingecko";
import { getTradFiMarketClock, type TradFiMarketClock } from "./market-clock";
import {
  alignHistoricalSeries,
  assessRiskFlags,
  computeSpread,
  computeSpreadStats,
  type HistoricalSpreadPoint,
  type RiskFlag,
  type SpreadDirection,
  type SpreadStatistics,
} from "./parity-math";

export interface SolanaIssuerToken {
  tokenId: string;
  symbol: string;
  name: string;
  issuer: string;
  solanaMint: string;
  decimals: number;
  dexPriceUsd: number | null;
  spreadBps: number | null;
  spreadPct: number | null;
  totalLiquidityUsd: number;
  volume24hUsd: number;
  topPoolAddress: string | null;
  topPoolName: string | null;
  topDex: string | null;
}

export interface ParityBoardAsset {
  rwaId: string;
  symbol: string;
  name: string;
  assetType: "stock" | "etf" | "commodity";
  image: string;
  referencePriceUsd: number;
  marketCapUsd: number;
  globalVolume24hUsd: number;
  priceChange24hPct: number | null;
  priceChange7dPct: number | null;
  sparkline7d: number[];
  // Primary (most liquid) Solana DEX venue
  primarySolana: SolanaIssuerToken;
  // All Solana issuers for cross-issuer parity comparison
  solanaIssuers: SolanaIssuerToken[];
  // Live parity metrics (Primary Solana DEX vs Global RWA Reference)
  dexPriceUsd: number;
  spreadUsd: number;
  spreadPct: number;
  spreadBps: number;
  direction: SpreadDirection;
  // Risk & Liquidity
  totalSolanaLiquidityUsd: number;
  totalSolanaVolume24hUsd: number;
  liquidityScore: number;
  riskFlags: RiskFlag[];
  lastUpdated: string;
}

export interface ParityBoardSummary {
  totalTrackedAssets: number;
  totalSolanaIssuers: number;
  totalSolanaLiquidityUsd: number;
  totalSolanaVolume24hUsd: number;
  avgAbsSpreadBps: number;
  widestPremium: { rwaId: string; symbol: string; spreadBps: number } | null;
  widestDiscount: { rwaId: string; symbol: string; spreadBps: number } | null;
}

export interface ParityBoardResponse {
  marketClock: TradFiMarketClock;
  summary: ParityBoardSummary;
  assets: ParityBoardAsset[];
  attribution: {
    text: string;
    url: string;
  };
  meta: {
    cached: boolean;
    fetchedAt: string;
  };
}

export interface SolanaPoolSummary {
  address: string;
  name: string;
  dex: string;
  tokenPriceUsd: number;
  spreadBps: number;
  reserveUsd: number;
  volume24hUsd: number;
  txns24hBuys: number;
  txns24hSells: number;
  priceChange24hPct: number | null;
}

export interface PoolTradeItem {
  id: string;
  txHash: string;
  timestamp: string;
  kind: string;
  volumeUsd: number;
  priceUsd: number;
  isAnomalous: boolean;
}

export interface AssetDislocationDetail {
  asset: ParityBoardAsset;
  selectedMint: string;
  marketClock: TradFiMarketClock;
  pools: SolanaPoolSummary[];
  spreadSeries: HistoricalSpreadPoint[];
  spreadStats: SpreadStatistics;
  recentTrades: PoolTradeItem[];
  attribution: {
    text: string;
    url: string;
  };
  meta: {
    cached: boolean;
    fetchedAt: string;
  };
}

interface CatalogEntry {
  rwaId: string;
  symbol: string;
  name: string;
  assetType: "stock" | "etf" | "commodity";
  image: string;
  tokens: Array<{
    tokenId: string;
    symbol: string;
    name: string;
    issuer: string;
    solanaMint: string;
  }>;
}

const ATTRIBUTION = {
  text: "Powered by CoinGecko API",
  url: "https://www.coingecko.com/en/api",
};

function parseNum(val: string | number | null | undefined): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "string") {
    const n = Number.parseFloat(val);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function formatDexName(dexId: string | null | undefined): string {
  if (!dexId) return "Solana DEX";
  const cleaned = dexId.replace(/[_-]+/g, " ").trim();
  return cleaned
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

/**
 * Discovers top CoinGecko RWAs that have live Solana SPL token contracts.
 * Cached for 15 minutes since token mint mappings rarely change.
 */
async function getSolanaRwaCatalog(): Promise<CatalogEntry[]> {
  const { data } = await cachedFetch<CatalogEntry[]>(
    "solana-rwa-catalog-v1",
    15 * 60 * 1000,
    async () => {
      const client = getCoingeckoClient();
      const markets = await client.rwas.getMarkets({
        per_page: 25,
        page: 1,
        order: "market_cap_desc",
      });

      const entries: CatalogEntry[] = [];
      const BATCH_SIZE = 6;

      for (let i = 0; i < markets.length; i += BATCH_SIZE) {
        const batch = markets.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          batch.map((m) =>
            client.rwas.getID(m.id, {
              tokens: true,
              tokenized_market_data: false,
            })
          )
        );

        for (let j = 0; j < results.length; j++) {
          const res = results[j];
          const market = batch[j];
          if (res.status !== "fulfilled") continue;

          const detail = res.value;
          const solTokens = (detail.tokens ?? [])
            .filter((t) => Boolean(t.platforms?.solana))
            .map((t) => ({
              tokenId: t.id ?? "",
              symbol: (t.symbol ?? market.symbol).toUpperCase(),
              name: t.name ?? market.name,
              issuer: t.issuer_details?.name ?? "Unknown Issuer",
              solanaMint: t.platforms!.solana,
            }));

          if (solTokens.length > 0) {
            entries.push({
              rwaId: market.id,
              symbol: market.symbol.toUpperCase(),
              name: market.name,
              assetType: market.asset_type,
              image: market.image,
              tokens: solTokens,
            });
          }
        }
      }

      return entries;
    }
  );

  return data;
}

/**
 * Builds the live RWA Parity Board by combining:
 * 1. CoinGecko /rwas/markets (global reference prices, mcap, 24h/7d change, sparklines)
 * 2. CoinGecko /onchain/networks/solana/tokens/multi/{addresses}?include=top_pools
 *    (live Solana DEX prices, pool TVL, 24h DEX volume, and DEX venues)
 */
export async function getParityBoard(): Promise<ParityBoardResponse> {
  const { data, cached, fetchedAt } = await cachedFetch<
    Omit<ParityBoardResponse, "meta" | "marketClock">
  >("rwa-parity-board-v1", 45 * 1000, async () => {
    const client = getCoingeckoClient();
    const clock = getTradFiMarketClock();

    const [catalog, markets] = await Promise.all([
      getSolanaRwaCatalog(),
      client.rwas.getMarkets({
        per_page: 25,
        page: 1,
        order: "market_cap_desc",
        price_change_percentage: "24h,7d",
        sparkline: true,
      }),
    ]);

    const marketById = new Map(markets.map((m) => [m.id, m]));

    // Collect unique Solana mints across all catalog entries
    const allMints = Array.from(
      new Set(catalog.flatMap((c) => c.tokens.map((t) => t.solanaMint)))
    );

    // Fetch onchain Solana token + top_pools in chunks of 30 (API limit)
    const onchainTokenMap = new Map<
      string,
      {
        priceUsd: number | null;
        decimals: number;
        totalLiquidityUsd: number;
        volume24hUsd: number;
        topPoolAddress: string | null;
        topPoolName: string | null;
        topDex: string | null;
      }
    >();

    const CHUNK_SIZE = 30;
    for (let i = 0; i < allMints.length; i += CHUNK_SIZE) {
      const chunk = allMints.slice(i, i + CHUNK_SIZE);
      try {
        const multiRes = await client.onchain.networks.tokens.multi.getAddresses(
          chunk.join(","),
          {
            network: "solana",
            include: "top_pools",
          }
        );

        const includedPools = new Map(
          (multiRes.included ?? []).map((p) => [p.id ?? "", p])
        );

        for (const item of multiRes.data ?? []) {
          const attrs = item.attributes;
          const mint = attrs.address;
          const priceUsd =
            attrs.price_usd !== null && attrs.price_usd !== undefined
              ? parseNum(attrs.price_usd)
              : null;

          // Resolve top pool from relationships
          const topPoolRefs =
            (
              item.relationships as {
                top_pools?: { data?: Array<{ id?: string }> };
              }
            )?.top_pools?.data ?? [];
          const firstPoolId = topPoolRefs[0]?.id;
          const poolObj = firstPoolId ? includedPools.get(firstPoolId) : undefined;

          onchainTokenMap.set(mint, {
            priceUsd: priceUsd && priceUsd > 0 ? priceUsd : null,
            decimals: attrs.decimals ?? 8,
            totalLiquidityUsd: parseNum(attrs.total_reserve_in_usd),
            volume24hUsd: parseNum(attrs.volume_usd?.h24),
            topPoolAddress: poolObj?.attributes?.address ?? null,
            topPoolName: poolObj?.attributes?.name ?? null,
            topDex: formatDexName(poolObj?.relationships?.dex?.data?.id),
          });
        }
      } catch (err) {
        console.error("[rwa-engine] multi.getAddresses chunk error:", err);
      }
    }

    const assets: ParityBoardAsset[] = [];

    for (const entry of catalog) {
      const market = marketById.get(entry.rwaId);
      const refPrice = market?.tokenized_market_data?.current_price ?? 0;
      if (!refPrice || refPrice <= 0) continue;

      const enrichedIssuers: SolanaIssuerToken[] = entry.tokens
        .map((t) => {
          const onchain = onchainTokenMap.get(t.solanaMint);
          const dexPrice = onchain?.priceUsd ?? null;
          const spread =
            dexPrice && dexPrice > 0 ? computeSpread(dexPrice, refPrice) : null;

          return {
            tokenId: t.tokenId,
            symbol: t.symbol,
            name: t.name,
            issuer: t.issuer,
            solanaMint: t.solanaMint,
            decimals: onchain?.decimals ?? 8,
            dexPriceUsd: dexPrice,
            spreadBps: spread?.spreadBps ?? null,
            spreadPct: spread?.spreadPct ?? null,
            totalLiquidityUsd: onchain?.totalLiquidityUsd ?? 0,
            volume24hUsd: onchain?.volume24hUsd ?? 0,
            topPoolAddress: onchain?.topPoolAddress ?? null,
            topPoolName: onchain?.topPoolName ?? null,
            topDex: onchain?.topDex ?? null,
          };
        })
        // Filter out issuers with no active Solana DEX price
        .filter((t) => t.dexPriceUsd !== null && t.dexPriceUsd > 0)
        // Sort by deepest Solana liquidity first
        .sort((a, b) => b.totalLiquidityUsd - a.totalLiquidityUsd);

      if (enrichedIssuers.length === 0) continue;

      const primary = enrichedIssuers[0];
      const dexPriceUsd = primary.dexPriceUsd!;
      const spread = computeSpread(dexPriceUsd, refPrice);

      // Guard against stale/unlisted micro-pools with > 25% bogus price
      if (Math.abs(spread.spreadPct) > 25) continue;

      const totalSolanaLiquidityUsd = enrichedIssuers.reduce(
        (acc, t) => acc + t.totalLiquidityUsd,
        0
      );
      const totalSolanaVolume24hUsd = enrichedIssuers.reduce(
        (acc, t) => acc + t.volume24hUsd,
        0
      );

      const { flags, liquidityScore } = assessRiskFlags({
        poolLiquidityUsd: primary.totalLiquidityUsd,
        volume24hUsd: primary.volume24hUsd,
        spreadBps: spread.spreadBps,
        gapRisk: clock.gapRisk,
        assetType: entry.assetType,
      });

      assets.push({
        rwaId: entry.rwaId,
        symbol: entry.symbol,
        name: entry.name,
        assetType: entry.assetType,
        image: entry.image,
        referencePriceUsd: refPrice,
        marketCapUsd: market?.tokenized_market_data?.market_cap ?? 0,
        globalVolume24hUsd: market?.tokenized_market_data?.total_volume ?? 0,
        priceChange24hPct:
          market?.tokenized_market_data?.price_change_percentage_24h ?? null,
        priceChange7dPct:
          market?.tokenized_market_data?.price_change_percentage_7d_in_currency ??
          null,
        sparkline7d:
          market?.tokenized_market_data?.sparkline_in_7d?.price?.slice(-48) ?? [],
        primarySolana: primary,
        solanaIssuers: enrichedIssuers,
        dexPriceUsd,
        spreadUsd: spread.spreadUsd,
        spreadPct: spread.spreadPct,
        spreadBps: spread.spreadBps,
        direction: spread.direction,
        totalSolanaLiquidityUsd,
        totalSolanaVolume24hUsd,
        liquidityScore,
        riskFlags: flags,
        lastUpdated:
          market?.tokenized_market_data?.last_updated ?? new Date().toISOString(),
      });
    }

    // Default order: largest absolute spread dislocations first (most actionable for traders)
    assets.sort((a, b) => Math.abs(b.spreadBps) - Math.abs(a.spreadBps));

    const totalSolanaLiquidityUsd = assets.reduce(
      (s, a) => s + a.totalSolanaLiquidityUsd,
      0
    );
    const totalSolanaVolume24hUsd = assets.reduce(
      (s, a) => s + a.totalSolanaVolume24hUsd,
      0
    );
    const avgAbsSpreadBps =
      assets.length > 0
        ? Math.round(
            (assets.reduce((s, a) => s + Math.abs(a.spreadBps), 0) /
              assets.length) *
              10
          ) / 10
        : 0;

    const premiums = assets
      .filter((a) => a.spreadBps > 0)
      .sort((a, b) => b.spreadBps - a.spreadBps);
    const discounts = assets
      .filter((a) => a.spreadBps < 0)
      .sort((a, b) => a.spreadBps - b.spreadBps);

    const summary: ParityBoardSummary = {
      totalTrackedAssets: assets.length,
      totalSolanaIssuers: assets.reduce(
        (s, a) => s + a.solanaIssuers.length,
        0
      ),
      totalSolanaLiquidityUsd,
      totalSolanaVolume24hUsd,
      avgAbsSpreadBps,
      widestPremium: premiums[0]
        ? {
            rwaId: premiums[0].rwaId,
            symbol: premiums[0].symbol,
            spreadBps: premiums[0].spreadBps,
          }
        : null,
      widestDiscount: discounts[0]
        ? {
            rwaId: discounts[0].rwaId,
            symbol: discounts[0].symbol,
            spreadBps: discounts[0].spreadBps,
          }
        : null,
    };

    return {
      summary,
      assets,
      attribution: ATTRIBUTION,
    };
  });

  return {
    marketClock: getTradFiMarketClock(),
    ...data,
    meta: { cached, fetchedAt },
  };
}

/**
 * Deep-dive dislocation analytics for a single Solana RWA:
 * - All active Solana DEX pools (Raydium, Orca, Meteora, etc.)
 * - 7-day hourly Solana DEX OHLCV vs Global RWA Reference price chart
 * - Rolling 7d Spread Z-Score & 24h empirical mean-reversion rate
 * - Recent 25 onchain swaps tape
 */
export async function getAssetDislocation(
  rwaId: string,
  mintOverride?: string
): Promise<AssetDislocationDetail | null> {
  const board = await getParityBoard();
  const asset = board.assets.find(
    (a) =>
      a.rwaId.toLowerCase() === rwaId.toLowerCase() ||
      a.symbol.toLowerCase() === rwaId.toLowerCase()
  );

  if (!asset) return null;

  const selectedIssuer =
    (mintOverride
      ? asset.solanaIssuers.find((i) => i.solanaMint === mintOverride)
      : null) ?? asset.primarySolana;

  const selectedMint = selectedIssuer.solanaMint;
  const cacheKey = `rwa-dislocation-v1:${asset.rwaId}:${selectedMint}`;

  const { data, cached, fetchedAt } = await cachedFetch<
    Omit<AssetDislocationDetail, "asset" | "marketClock" | "meta">
  >(cacheKey, 60 * 1000, async () => {
    const client = getCoingeckoClient();

    // 1. Fetch all Solana DEX pools for this mint + 7d hourly global RWA reference prices
    const [poolsRes, refChartRes] = await Promise.all([
      client.onchain.networks.tokens.pools.get(selectedMint, {
        network: "solana",
        include: "dex",
        sort: "h24_volume_usd_liquidity_desc",
      }),
      client.rwas.marketChart.get(asset.rwaId, {
        days: "7",
        interval: "hourly",
      }),
    ]);

    const pools: SolanaPoolSummary[] = (poolsRes.data ?? [])
      .slice(0, 8)
      .map((p) => {
        const a = p.attributes;
        const tokenPrice =
          parseNum(a.token_price_usd) || parseNum(a.base_token_price_usd);
        const sp = computeSpread(tokenPrice, asset.referencePriceUsd);

        return {
          address: a.address,
          name: a.name,
          dex: formatDexName(p.relationships?.dex?.data?.id),
          tokenPriceUsd: tokenPrice,
          spreadBps: sp.spreadBps,
          reserveUsd: parseNum(a.reserve_in_usd),
          volume24hUsd: parseNum(a.volume_usd?.h24),
          txns24hBuys: a.transactions?.h24?.buys ?? 0,
          txns24hSells: a.transactions?.h24?.sells ?? 0,
          priceChange24hPct: a.price_change_percentage?.h24
            ? parseNum(a.price_change_percentage.h24)
            : null,
        };
      })
      .filter((p) => p.tokenPriceUsd > 0);

    const topPoolAddress = pools[0]?.address ?? selectedIssuer.topPoolAddress;

    let spreadSeries: HistoricalSpreadPoint[] = [];
    let recentTrades: PoolTradeItem[] = [];

    if (topPoolAddress) {
      const [ohlcvRes, tradesRes] = await Promise.allSettled([
        client.onchain.networks.pools.ohlcv.getTimeframe("hour", {
          network: "solana",
          pool_address: topPoolAddress,
          token: selectedMint,
          aggregate: "1",
          limit: 168,
          currency: "usd",
        }),
        client.onchain.networks.pools.trades.get(topPoolAddress, {
          network: "solana",
          token: selectedMint,
          per_page: 25,
        }),
      ]);

      if (ohlcvRes.status === "fulfilled") {
        const candles = ohlcvRes.value.data?.attributes?.ohlcv_list ?? [];
        const refPrices = refChartRes.tokenized_prices ?? [];
        spreadSeries = alignHistoricalSeries(candles, refPrices);
      }

      if (tradesRes.status === "fulfilled") {
        recentTrades = (tradesRes.value.data ?? []).slice(0, 20).map((t) => {
          const a = t.attributes;
          // Determine the execution price of our RWA token in this trade
          const isToRwa =
            a.to_token_address.toLowerCase() === selectedMint.toLowerCase();
          const priceUsd = isToRwa
            ? parseNum(a.price_to_in_usd)
            : parseNum(a.price_from_in_usd);

          return {
            id: t.id,
            txHash: a.tx_hash,
            timestamp: a.block_timestamp,
            kind: a.kind,
            volumeUsd: parseNum(a.volume_in_usd),
            priceUsd,
            isAnomalous: a.is_anomalous,
          };
        });
      }
    }

    const activeSpreadBps = selectedIssuer.spreadBps ?? asset.spreadBps;
    const spreadStats = computeSpreadStats(spreadSeries, activeSpreadBps);

    return {
      selectedMint,
      pools,
      spreadSeries,
      spreadStats,
      recentTrades,
      attribution: ATTRIBUTION,
    };
  });

  return {
    asset,
    marketClock: getTradFiMarketClock(),
    ...data,
    meta: { cached, fetchedAt },
  };
}
