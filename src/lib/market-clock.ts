export type MarketSession =
  | "REGULAR_OPEN"
  | "PRE_MARKET"
  | "AFTER_HOURS"
  | "OVERNIGHT_CLOSED"
  | "WEEKEND_CLOSED"
  | "HOLIDAY_CLOSED";

export type GapRiskLevel = "LOW" | "MEDIUM" | "HIGH";

export interface TradFiMarketClock {
  session: MarketSession;
  label: string;
  isUsEquityOpen: boolean;
  gapRisk: GapRiskLevel;
  gapRiskNote: string;
  etTimeFormatted: string;
  nextEventLabel: string;
  minutesUntilNextEvent: number;
  timestampIso: string;
}

// 2026 NYSE market holidays (YYYY-MM-DD in America/New_York)
const NYSE_HOLIDAYS_2026 = new Set([
  "2026-01-01", // New Year's Day
  "2026-01-19", // MLK Day
  "2026-02-16", // Presidents' Day
  "2026-04-03", // Good Friday
  "2026-05-25", // Memorial Day
  "2026-06-19", // Juneteenth
  "2026-07-03", // Independence Day (observed)
  "2026-09-07", // Labor Day
  "2026-11-26", // Thanksgiving
  "2026-12-25", // Christmas
]);

function getEtParts(date: Date): {
  year: number;
  month: number;
  day: number;
  weekday: string;
  hour: number;
  minute: number;
  isoDate: string;
  formatted: string;
} {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";

  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  const rawHour = Number(get("hour"));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(get("minute"));
  const weekday = get("weekday");
  const isoDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const timeStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);

  return { year, month, day, weekday, hour, minute, isoDate, formatted: timeStr };
}

/**
 * Computes US equity (NYSE/NASDAQ) session status and weekend/after-hours gap risk.
 * Solana DEXes trade 24/7, so when US markets are closed, onchain RWA spreads widen.
 */
export function getTradFiMarketClock(now: Date = new Date()): TradFiMarketClock {
  const et = getEtParts(now);
  const minsOfDay = et.hour * 60 + et.minute;

  const PRE_OPEN = 4 * 60; // 04:00 ET
  const REG_OPEN = 9 * 60 + 30; // 09:30 ET
  const REG_CLOSE = 16 * 60; // 16:00 ET
  const AFTER_CLOSE = 20 * 60; // 20:00 ET

  const isWeekend = et.weekday === "Sat" || et.weekday === "Sun";
  const isHoliday = NYSE_HOLIDAYS_2026.has(et.isoDate);

  if (isWeekend) {
    const daysUntilMon = et.weekday === "Sat" ? 2 : 1;
    const minsLeftToday = 24 * 60 - minsOfDay;
    const minutesUntilNextEvent =
      minsLeftToday + (daysUntilMon - 1) * 24 * 60 + REG_OPEN;

    return {
      session: "WEEKEND_CLOSED",
      label: "US Markets Closed (Weekend)",
      isUsEquityOpen: false,
      gapRisk: "HIGH",
      gapRiskNote:
        "TradFi reference prices are frozen until Monday 09:30 ET; Solana DEX pools are price-discovering 24/7.",
      etTimeFormatted: et.formatted,
      nextEventLabel: "Opens Mon 09:30 ET",
      minutesUntilNextEvent,
      timestampIso: now.toISOString(),
    };
  }

  if (isHoliday) {
    const minutesUntilNextEvent = 24 * 60 - minsOfDay + REG_OPEN;
    return {
      session: "HOLIDAY_CLOSED",
      label: "US Markets Closed (Holiday)",
      isUsEquityOpen: false,
      gapRisk: "HIGH",
      gapRiskNote:
        "NYSE/NASDAQ holiday — expect wider onchain RWA spreads and lower arbitrageur rebalancing.",
      etTimeFormatted: et.formatted,
      nextEventLabel: "Next Session 09:30 ET",
      minutesUntilNextEvent,
      timestampIso: now.toISOString(),
    };
  }

  if (minsOfDay >= REG_OPEN && minsOfDay < REG_CLOSE) {
    return {
      session: "REGULAR_OPEN",
      label: "US Markets Open",
      isUsEquityOpen: true,
      gapRisk: "LOW",
      gapRiskNote:
        "Primary US equity markets are live. Arbitrageurs actively tighten Solana RWA spreads toward parity.",
      etTimeFormatted: et.formatted,
      nextEventLabel: "Closes 16:00 ET",
      minutesUntilNextEvent: REG_CLOSE - minsOfDay,
      timestampIso: now.toISOString(),
    };
  }

  if (minsOfDay >= PRE_OPEN && minsOfDay < REG_OPEN) {
    return {
      session: "PRE_MARKET",
      label: "US Pre-Market",
      isUsEquityOpen: false,
      gapRisk: "MEDIUM",
      gapRiskNote:
        "Thin TradFi pre-market liquidity. Expect moderate dislocations ahead of the 09:30 ET opening bell.",
      etTimeFormatted: et.formatted,
      nextEventLabel: "Opens 09:30 ET",
      minutesUntilNextEvent: REG_OPEN - minsOfDay,
      timestampIso: now.toISOString(),
    };
  }

  if (minsOfDay >= REG_CLOSE && minsOfDay < AFTER_CLOSE) {
    return {
      session: "AFTER_HOURS",
      label: "US After-Hours",
      isUsEquityOpen: false,
      gapRisk: "MEDIUM",
      gapRiskNote:
        "Post-close earnings and headlines can push Solana DEX prices away from the 16:00 ET close.",
      etTimeFormatted: et.formatted,
      nextEventLabel: "After-Hours Ends 20:00 ET",
      minutesUntilNextEvent: AFTER_CLOSE - minsOfDay,
      timestampIso: now.toISOString(),
    };
  }

  // Overnight closed (20:00 - 04:00 ET)
  const minutesUntilNextEvent =
    minsOfDay >= AFTER_CLOSE
      ? 24 * 60 - minsOfDay + PRE_OPEN
      : PRE_OPEN - minsOfDay;

  return {
    session: "OVERNIGHT_CLOSED",
    label: "US Overnight Closed",
    isUsEquityOpen: false,
    gapRisk: "HIGH",
    gapRiskNote:
      "Overnight session — Solana RWA DEXes remain active while US equities are closed, increasing gap risk.",
    etTimeFormatted: et.formatted,
    nextEventLabel: "Pre-Market 04:00 ET",
    minutesUntilNextEvent,
    timestampIso: now.toISOString(),
  };
}
