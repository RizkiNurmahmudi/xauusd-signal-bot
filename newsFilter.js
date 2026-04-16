// ================================================================
// newsFilter.js — Filter berita high-impact (NFP, FOMC, CPI, dll)
// Blokir sinyal ±30 menit dari event penting
// ================================================================

const config = require("./config");

// Cache news agar tidak fetch tiap scan
let cachedEvents  = [];
let lastFetchTime = 0;
const CACHE_TTL   = 60 * 60 * 1000; // Refresh tiap 1 jam

/**
 * Kata kunci event high-impact yang mempengaruhi XAU/USD
 */
const HIGH_IMPACT_KEYWORDS = [
  "nfp", "non-farm", "nonfarm",
  "fomc", "federal reserve", "fed rate", "interest rate",
  "cpi", "inflation",
  "gdp",
  "pce",
  "jobless claims",
  "unemployment",
  "ism",
  "durable goods",
  "retail sales",
  "treasury",
  "powell", "yellen",
  "gold", "xau",
];

/**
 * Ambil event kalender ekonomi dari Forex Factory JSON
 */
async function fetchNewsEvents() {
  const now = Date.now();
  if (cachedEvents.length > 0 && now - lastFetchTime < CACHE_TTL) {
    return cachedEvents;
  }

  try {
    const res = await fetch(config.NEWS_API_URL, {
      headers: { "Accept": "application/json" },
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    // Filter hanya high-impact events (USD karena XAU sangat sensitif ke USD)
    cachedEvents = data.filter(e =>
      (e.impact === "High" || e.impact === "3") &&
      (e.country === "USD" || e.currency === "USD" ||
       HIGH_IMPACT_KEYWORDS.some(kw =>
         (e.title || e.name || "").toLowerCase().includes(kw)
       ))
    );

    lastFetchTime = now;
    console.log(`[NewsFilter] Berhasil load ${cachedEvents.length} high-impact events`);
    return cachedEvents;

  } catch (err) {
    console.warn(`[NewsFilter] Gagal fetch news: ${err.message}. Lanjut tanpa filter.`);
    return [];
  }
}

/**
 * Cek apakah saat ini dalam window news blackout
 * @returns {{ blocked: boolean, reason: string, events: string[] }}
 */
async function isNewsBlackout() {
  if (!config.NEWS_FILTER_ENABLED) {
    return { blocked: false, reason: "News filter dinonaktifkan.", events: [] };
  }

  const events  = await fetchNewsEvents();
  const now     = Date.now();
  const window  = config.NEWS_BLACKOUT_MINUTES * 60 * 1000;
  const blocked = [];

  for (const e of events) {
    const eventTime = new Date(e.date || e.dateUtc || e.time || "").getTime();
    if (isNaN(eventTime)) continue;
    if (Math.abs(now - eventTime) <= window) {
      blocked.push(e.title || e.name || "Unknown Event");
    }
  }

  if (blocked.length > 0) {
    return {
      blocked: true,
      reason:  `News blackout aktif: ${blocked.join(", ")}. Trading diblokir ±${config.NEWS_BLACKOUT_MINUTES} menit.`,
      events:  blocked,
    };
  }

  return { blocked: false, reason: "Tidak ada event berita dalam window blackout.", events: [] };
}

/**
 * Ambil event hari ini (untuk info di Telegram)
 */
async function getTodayEvents() {
  const events = await fetchNewsEvents();
  const today  = new Date().toISOString().split("T")[0];
  return events.filter(e => {
    const d = new Date(e.date || e.dateUtc || e.time || "");
    return d.toISOString().split("T")[0] === today;
  });
}

module.exports = { isNewsBlackout, fetchNewsEvents, getTodayEvents };
