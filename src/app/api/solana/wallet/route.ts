import { NextResponse } from "next/server";
import { getParityBoard } from "@/lib/rwa-engine";
import { fetchWalletRwaHoldings } from "@/lib/solana-execution";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const address = searchParams.get("address")?.trim();

    if (!address) {
      return NextResponse.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "Missing Solana wallet address parameter.",
          },
        },
        { status: 400 }
      );
    }

    const board = await getParityBoard();
    const snapshot = await fetchWalletRwaHoldings(address, board.assets);
    return NextResponse.json(snapshot);
  } catch (err) {
    return NextResponse.json(
      {
        error: {
          code: "WALLET_SCAN_ERROR",
          message:
            err instanceof Error
              ? err.message
              : "Invalid Solana address or RPC error.",
        },
      },
      { status: 400 }
    );
  }
}
