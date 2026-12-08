/**
 * Phase 3 Live End-to-End Verification Script
 * Verifies:
 *  1. GET /api/solana/quote   -> Live Raydium/Jupiter True Net Edge + 4-size curve
 *  2. POST /api/solana/simulate -> Live $0 Solana Mainnet RPC mint & pool verification
 *  3. GET /api/solana/wallet  -> Live Solana Mainnet SPL + Token-2022 wallet scanner
 */

const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

async function run() {
  console.log("=== 1. Testing GET /api/solana/quote (NVDA Sell $2,500) ===");
  const qRes = await fetch(
    `${BASE}/api/solana/quote?rwaId=nvidia&side=sell&sizeUsd=2500&slippageBps=50`
  );
  const q = await qRes.json();
  assert(qRes.ok, `Quote failed: ${JSON.stringify(q)}`);
  assert(q.sizeCurve?.length === 4, "Expected 4-point size curve");
  console.log("OK:", {
    quoteSource: q.quoteSource,
    side: q.side,
    verdict: q.verdict,
    grossEdgeBps: q.grossEdgeBps,
    priceImpactPct: q.priceImpactPct,
    poolFeeBps: q.poolFeeBps,
    netEdgeBps: q.netEdgeBps,
    netEdgeUsd: q.netEdgeUsd,
    effectivePriceUsd: q.effectivePriceUsd,
    maxProfitableSizeUsd: q.maxProfitableSizeUsd,
    hops: q.hops.length,
  });

  console.log("\n=== 2. Testing POST /api/solana/simulate (Mainnet $0 Dry-Run) ===");
  const sRes = await fetch(`${BASE}/api/solana/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tokenMint: q.tokenMint,
      poolAddress: q.hops[0]?.poolId ?? null,
      quoteSource: q.quoteSource,
      hopsCount: Math.max(1, q.hops.length),
    }),
  });
  const sim = await sRes.json();
  assert(sRes.ok && sim.ok && sim.mintVerified, `Simulate failed: ${JSON.stringify(sim)}`);
  console.log("OK:", {
    slot: sim.slot,
    tokenProgram: sim.tokenProgram,
    mintVerified: sim.mintVerified,
    poolVerified: sim.poolVerified,
    estimatedComputeUnits: sim.estimatedComputeUnits,
    estimatedNetworkFeeSol: sim.estimatedNetworkFeeSol,
    priorityFeeMicroLamports: sim.estimatedPriorityFeeMicroLamports,
  });

  console.log("\n=== 3. Testing GET /api/solana/wallet (Mainnet RPC Scan) ===");
  // Scan a well-known public Solana mainnet address (Solana Foundation / system-safe valid pubkey)
  const testPubkey = "Vote111111111111111111111111111111111111111";
  const wRes = await fetch(`${BASE}/api/solana/wallet?address=${testPubkey}`);
  const w = await wRes.json();
  assert(wRes.ok && typeof w.solBalance === "number", `Wallet scan failed: ${JSON.stringify(w)}`);
  console.log("OK:", {
    address: w.address,
    slot: w.slot,
    solBalance: w.solBalance,
    usdcBalance: w.usdcBalance,
    scannedTokenAccounts: w.scannedTokenAccounts,
    rwaHoldingsFound: w.holdings.length,
  });

  console.log("\nALL PHASE 3 VERIFICATIONS PASSED!");
}

run().catch((err) => {
  console.error("Phase 3 verification error:", err);
  process.exit(1);
});
