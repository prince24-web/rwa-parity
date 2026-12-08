/**
 * Phase 1 Live Verification Script for RWA Parity
 * Verifies:
 *  1. GET /api/health  -> CoinGecko Pro ping + TradFi Market Clock
 *  2. GET /api/parity  -> Live Solana RWA Parity Board (multiple asset types, spreads, liquidity)
 *  3. GET /api/parity/nvidia -> Deep dislocation detail (Solana DEX pools, 7d spread series, Z-score, trades)
 */

const BASE = process.env.BASE_URL || "http://127.0.0.1:3099";

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

async function run() {
  console.log("=== 1. Testing GET /api/health ===");
  const healthRes = await fetch(`${BASE}/api/health`);
  const health = await healthRes.json();
  assert(healthRes.ok && health.ok, `Health check failed: ${JSON.stringify(health)}`);
  console.log("OK:", {
    gecko_says: health.coingecko?.gecko_says,
    session: health.marketClock?.session,
    etTime: health.marketClock?.etTimeFormatted,
    gapRisk: health.marketClock?.gapRisk,
  });

  console.log("\n=== 2. Testing GET /api/parity ===");
  const t0 = Date.now();
  const parityRes = await fetch(`${BASE}/api/parity`);
  const parity = await parityRes.json();
  assert(parityRes.ok && Array.isArray(parity.assets), `Parity board failed: ${JSON.stringify(parity)}`);
  assert(parity.assets.length >= 5, `Expected >= 5 Solana RWAs, got ${parity.assets.length}`);
  console.log(`OK (${Date.now() - t0}ms): ${parity.assets.length} Solana RWAs tracked`);
  console.log("Summary:", parity.summary);
  console.log("Top 5 Dislocations:");
  for (const a of parity.assets.slice(0, 5)) {
    console.log(
      `  ${a.symbol.padEnd(6)} (${a.assetType.padEnd(9)}) | Ref: $${a.referencePriceUsd.toFixed(2).padStart(8)} | Sol DEX: $${a.dexPriceUsd.toFixed(2).padStart(8)} | Spread: ${(a.spreadBps >= 0 ? "+" : "") + a.spreadBps.toFixed(1)} bps | TVL: $${Math.round(a.totalSolanaLiquidityUsd).toLocaleString()} | Issuers: ${a.solanaIssuers.length} | Top DEX: ${a.primarySolana.topDex}`
    );
  }

  // Test caching on second call
  const t1 = Date.now();
  const parityRes2 = await fetch(`${BASE}/api/parity`);
  const parity2 = await parityRes2.json();
  assert(parity2.meta?.cached === true, "Expected second /api/parity call to hit server cache");
  console.log(`Cache verified: second call took ${Date.now() - t1}ms (cached=true)`);

  console.log("\n=== 3. Testing GET /api/parity/nvidia ===");
  const targetId = parity.assets.find((a) => a.rwaId === "nvidia")?.rwaId || parity.assets[0].rwaId;
  const detailRes = await fetch(`${BASE}/api/parity/${targetId}`);
  const detail = await detailRes.json();
  assert(detailRes.ok && detail.asset, `Detail failed: ${JSON.stringify(detail)}`);
  assert(detail.pools.length >= 1, "Expected >= 1 Solana DEX pool");
  assert(detail.spreadSeries.length >= 10, `Expected >= 10 aligned historical spread points, got ${detail.spreadSeries.length}`);
  console.log(`OK (${targetId}):`, {
    selectedMint: detail.selectedMint,
    poolsCount: detail.pools.length,
    topPool: detail.pools[0],
    spreadPoints: detail.spreadSeries.length,
    spreadStats: detail.spreadStats,
    recentTradesCount: detail.recentTrades.length,
    sampleTrade: detail.recentTrades[0] ?? null,
  });

  console.log("\nALL PHASE 1 VERIFICATIONS PASSED!");
}

run().catch((err) => {
  console.error("Verification error:", err);
  process.exit(1);
});
