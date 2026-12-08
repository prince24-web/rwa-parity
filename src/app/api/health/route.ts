import { NextResponse } from "next/server";
import { formatCoingeckoError, getCoingeckoClient } from "@/lib/coingecko";
import { getTradFiMarketClock } from "@/lib/market-clock";

export async function GET() {
  try {
    const client = getCoingeckoClient();
    const ping = await client.ping.get();
    const marketClock = getTradFiMarketClock();

    return NextResponse.json({
      ok: true,
      coingecko: ping,
      marketClock,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const formatted = formatCoingeckoError(err);
    return NextResponse.json(
      { ok: false, error: formatted },
      { status: formatted.status }
    );
  }
}
