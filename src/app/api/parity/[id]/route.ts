import { NextResponse } from "next/server";
import { formatCoingeckoError } from "@/lib/coingecko";
import { getAssetDislocation } from "@/lib/rwa-engine";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const mint = searchParams.get("mint") ?? undefined;

    const detail = await getAssetDislocation(id, mint);
    if (!detail) {
      return NextResponse.json(
        {
          error: {
            code: "RWA_NOT_FOUND",
            message: `No tracked Solana RWA found for "${id}".`,
          },
        },
        { status: 404 }
      );
    }

    return NextResponse.json(detail);
  } catch (err) {
    const formatted = formatCoingeckoError(err);
    return NextResponse.json(
      { error: formatted },
      { status: formatted.status }
    );
  }
}
