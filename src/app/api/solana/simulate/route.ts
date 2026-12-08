import { NextResponse } from "next/server";
import { runMainnetDryRun, type QuoteSource } from "@/lib/solana-execution";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      tokenMint?: string;
      poolAddress?: string | null;
      quoteSource?: QuoteSource;
      hopsCount?: number;
    };

    if (!body.tokenMint || typeof body.tokenMint !== "string") {
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "Missing tokenMint." } },
        { status: 400 }
      );
    }

    const result = await runMainnetDryRun({
      tokenMint: body.tokenMint,
      poolAddress: body.poolAddress ?? null,
      quoteSource: body.quoteSource ?? "Raydium Trade API",
      hopsCount: typeof body.hopsCount === "number" ? body.hopsCount : 1,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error: {
          code: "SIMULATION_ERROR",
          message:
            err instanceof Error
              ? err.message
              : "Mainnet RPC dry-run failed.",
        },
      },
      { status: 500 }
    );
  }
}
