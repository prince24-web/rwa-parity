import { NextResponse } from "next/server";
import { getParityBoard } from "@/lib/rwa-engine";
import { analyzeTrueNetEdge, type TradeSide } from "@/lib/solana-execution";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rwaId = searchParams.get("rwaId");
    const mintParam = searchParams.get("mint");
    const sideParam = (searchParams.get("side") ?? "buy").toLowerCase();
    const sizeParam = Number(searchParams.get("sizeUsd") ?? "2500");
    const slippageBps = Number(searchParams.get("slippageBps") ?? "50");

    if (!rwaId) {
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "Missing rwaId parameter." } },
        { status: 400 }
      );
    }

    const side: TradeSide = sideParam === "sell" ? "sell" : "buy";
    const tradeSizeUsd =
      Number.isFinite(sizeParam) && sizeParam >= 10 && sizeParam <= 1_000_000
        ? sizeParam
        : 2500;

    const board = await getParityBoard();
    const asset = board.assets.find(
      (a) =>
        a.rwaId.toLowerCase() === rwaId.toLowerCase() ||
        a.symbol.toLowerCase() === rwaId.toLowerCase()
    );

    if (!asset) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Unknown RWA "${rwaId}".` } },
        { status: 404 }
      );
    }

    const issuer =
      (mintParam
        ? asset.solanaIssuers.find((i) => i.solanaMint === mintParam)
        : null) ?? asset.primarySolana;

    const analysis = await analyzeTrueNetEdge({
      side,
      tradeSizeUsd,
      tokenMint: issuer.solanaMint,
      tokenSymbol: issuer.symbol,
      tokenDecimals: issuer.decimals,
      referencePriceUsd: asset.referencePriceUsd,
      dexSpotPriceUsd: issuer.dexPriceUsd ?? asset.dexPriceUsd,
      poolLiquidityUsd: issuer.totalLiquidityUsd,
      slippageBps: Number.isFinite(slippageBps) ? slippageBps : 50,
      primaryPoolAddress: issuer.topPoolAddress,
    });

    return NextResponse.json(analysis);
  } catch (err) {
    return NextResponse.json(
      {
        error: {
          code: "QUOTE_ERROR",
          message:
            err instanceof Error ? err.message : "Failed to compute swap quote.",
        },
      },
      { status: 500 }
    );
  }
}
