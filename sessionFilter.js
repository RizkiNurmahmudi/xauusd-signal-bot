// ================================================================
// sessionFilter.js — Filter sesi trading berdasarkan jam UTC
// London, NY, Overlap — hindari Asia & low-volume hours
// ================================================================

const config = require("./config");

/**
 * Semua sesi dalam UTC hour
 */
const SESSIONS = {
  asia:    { start: 0,  end: 7,  label: "Asia Session",          quality: "poor"      },
  london:  { start: 7,  end: 12, label: "London Session",        quality: "good"      },
  overlap: { start: 12, end: 15, label: "London-NY Overlap",     quality: "excellent" },
  ny:      { start: 15, end: 20, label: "New York Session",      quality: "good"      },
  nyClose: { start: 20, end: 22, label: "NY Close",              quality: "fair"      },
  dead:    { start: 22, end: 24, label: "Dead Zone",             quality: "poor"      },
};

/**
 * Ambil sesi saat ini berdasarkan jam UTC
 * @returns {{ session, label, quality, allowed }}
 */
function getCurrentSession(nowUtcHour = null) {
  const hour = nowUtcHour !== null ? nowUtcHour : new Date().getUTCHours();

  for (const [key, sess] of Object.entries(SESSIONS)) {
    if (hour >= sess.start && hour < sess.end) {
      return {
        session: key,
        label:   sess.label,
        quality: sess.quality,
        allowed: sess.quality === "excellent" || sess.quality === "good",
        hour,
      };
    }
  }

  return {
    session: "unknown",
    label:   "Unknown",
    quality: "poor",
    allowed: false,
    hour,
  };
}

/**
 * Cek apakah waktu sekarang valid untuk trading
 * @returns {{ allowed: boolean, reason: string, session: string }}
 */
function isValidTradingSession() {
  if (!config.SESSION_FILTER_ENABLED) {
    return { allowed: true, reason: "Session filter dinonaktifkan.", session: "ALL" };
  }

  const sess = getCurrentSession();

  if (!sess.allowed) {
    return {
      allowed: false,
      reason:  `Sesi ${sess.label} tidak ideal untuk scalping XAUUSD (quality: ${sess.quality}).`,
      session: sess.label,
    };
  }

  return {
    allowed: true,
    reason:  `Sesi ${sess.label} — kondisi baik untuk trading.`,
    session: sess.label,
  };
}

/**
 * Deskripsi sesi hari ini + jam yang direkomendasikan (WIB = UTC+7)
 */
function getSessionSchedule() {
  const schedule = Object.entries(SESSIONS).map(([key, s]) => ({
    session:  s.label,
    utc:      `${String(s.start).padStart(2,"0")}:00–${String(s.end).padStart(2,"0")}:00`,
    wib:      `${String((s.start + 7) % 24).padStart(2,"0")}:00–${String((s.end + 7) % 24).padStart(2,"0")}:00`,
    quality:  s.quality,
    trading:  s.quality === "excellent" || s.quality === "good" ? "✅" : "❌",
  }));
  return schedule;
}

module.exports = { getCurrentSession, isValidTradingSession, getSessionSchedule };
