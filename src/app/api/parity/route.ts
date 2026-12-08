import { NextResponse } from "next/server";
import { formatCoingeckoError } from "@/lib/coingecko";
import { getParityBoard } from "@/lib/rwa-engine";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const assetType = searchParams.get("type"); // stock | etf | commodity
    const sortBy = searchParams.get("sort"); // spread | liquidity | volume | mcap

    const board = await getParityBoard();

    let assets = [...board.assets];

    if (assetType && ["stock", "etf", "commodity"].includes(assetType)) {
      assets = assets.filter((a) => a.assetType === assetType);
    }

    switch (sortBy) {
      case "liquidity":
        assets.sort(
          (a, b) => b.totalSolanaLiquidityUsd - a.totalSolanaLiquidityUsd
        );
        break;
      case "volume":
        assets.sort(
          (a, b) => b.totalSolanaVolume24hUsd - a.totalSolanaVolume24hUsd
        );
        break;
      case "mcap":
        assets.sort((a, b) => b.marketCapUsd - a.marketCapUsd);
        break;
      case "spread":
      default:
        assets.sort((a, b) => Math.abs(b.spreadBps) - Math.abs(a.spreadBps));
        break;
    }

    return NextResponse.json({
      ...board,
      assets,
    });
  } catch (err) {
    const formatted = formatCoingeckoError(err);
    return NextResponse.json(
      { error: formatted },
      { status: formatted.status }
    );
  }
}
