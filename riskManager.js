// ================================================================
// riskManager.js — Manajemen risiko dinamis
// Position sizing, ATR-based SL, TP levels, trailing stop,
// daily loss limit, consecutive loss protection
// ================================================================

const config = require("./config");

// ── State risiko harian (reset tiap hari) ─────────────────────
const riskState = {
  dailyLossPct:       0,
  consecutiveLoss:    0,
  consecutiveWin:     0,
  dailyTrades:        0,
  tradingHalted:      false,
  haltReason:         "",
  lastResetDate:      new Date().toISOString().split("T")[0],
};

/**
 * Reset state harian jika hari berganti
 */
function checkDailyReset() {
  const today = new Date().toISOString().split("T")[0];
  if (riskState.lastResetDate !== today) {
    riskState.dailyLossPct    = 0;
    riskState.consecutiveLoss = 0;
    riskState.consecutiveWin  = 0;
    riskState.dailyTrades     = 0;
    riskState.tradingHalted   = false;
    riskState.haltReason      = "";
    riskState.lastResetDate   = today;
    console.log("[RiskManager] State harian direset.");
  }
}

/**
 * Cek apakah trading masih diizinkan
 */
function isTradingAllowed() {
  checkDailyReset();

  if (riskState.tradingHalted) {
    return { allowed: false, reason: riskState.haltReason };
  }

  if (riskState.dailyLossPct >= config.MAX_DAILY_LOSS_PERCENT) {
    riskState.tradingHalted = true;
    riskState.haltReason    = `Daily loss limit tercapai (${riskState.dailyLossPct.toFixed(2)}%).`;
    return { allowed: false, reason: riskState.haltReason };
  }

  if (riskState.consecutiveLoss >= config.MAX_CONSECUTIVE_LOSS) {
    riskState.tradingHalted = true;
    riskState.haltReason    = `${config.MAX_CONSECUTIVE_LOSS} loss berturut-turut. Trading dihentikan hari ini.`;
    return { allowed: false, reason: riskState.haltReason };
  }

  return { allowed: true, reason: "" };
}

/**
 * Hitung ukuran posisi dinamis berdasarkan risiko
 * @param {number} accountBalance - Saldo akun dalam USD
 * @param {number} entryPrice
 * @param {number} stopLoss
 * @returns {{ lotSize, riskAmount, pipRisk }}
 */
function calculatePositionSize(accountBalance, entryPrice, stopLoss) {
  const riskAmount = accountBalance * (config.RISK_PERCENT / 100);
  const pipRisk    = Math.abs(entryPrice - stopLoss);

  // XAUUSD: 1 standard lot = 100 oz
  // 1 pip pergerakan = $1 per 0.01 lot = $100 per 1 lot
  // lotSize = riskAmount / (pipRisk * 100)
  const lotSize = pipRisk === 0 ? 0 : riskAmount / (pipRisk * 100);
  const rounded = Math.max(0.01, parseFloat(lotSize.toFixed(2)));

  return {
    lotSize:     rounded,
    riskAmount:  parseFloat(riskAmount.toFixed(2)),
    pipRisk:     parseFloat(pipRisk.toFixed(2)),
    riskPercent: config.RISK_PERCENT,
  };
}

/**
 * Hitung level SL dinamis berbasis ATR
 * @param {"LONG"|"SHORT"} direction
 * @param {number} entryPrice
 * @param {number} atr
 * @param {number} swingLevel - swing low (LONG) atau swing high (SHORT)
 * @returns {number} stopLoss price
 */
function calculateDynamicSL(direction, entryPrice, atr, swingLevel) {
  const atrSL   = atr * config.ATR_SL_MULTIPLIER;
  const swingSL = direction === "LONG"
    ? swingLevel - atr * 0.3
    : swingLevel + atr * 0.3;

  // Gunakan SL yang lebih jauh (lebih aman)
  if (direction === "LONG") {
    return parseFloat(Math.min(entryPrice - atrSL, swingSL).toFixed(2));
  } else {
    return parseFloat(Math.max(entryPrice + atrSL, swingSL).toFixed(2));
  }
}

/**
 * Hitung semua Take Profit levels
 * @param {"LONG"|"SHORT"} direction
 * @param {number} entryPrice
 * @param {number} stopLoss
 * @returns {{ tp1, tp2, tp3, risk }}
 */
function calculateTPLevels(direction, entryPrice, stopLoss) {
  const risk = Math.abs(entryPrice - stopLoss);
  const sign = direction === "LONG" ? 1 : -1;

  return {
    tp1:  parseFloat((entryPrice + sign * risk * config.TP_RATIOS[0]).toFixed(2)),
    tp2:  parseFloat((entryPrice + sign * risk * config.TP_RATIOS[1]).toFixed(2)),
    tp3:  parseFloat((entryPrice + sign * risk * config.TP_RATIOS[2]).toFixed(2)),
    risk: parseFloat(risk.toFixed(2)),
  };
}

/**
 * Update state setelah trade selesai
 * @param {"WIN"|"LOSS"|"BREAKEVEN"} outcome
 * @param {number} pnlPercent - P&L dalam persen akun
 */
function recordTradeOutcome(outcome, pnlPercent = 0) {
  checkDailyReset();
  riskState.dailyTrades++;

  if (outcome === "LOSS") {
    riskState.consecutiveLoss++;
    riskState.consecutiveWin = 0;
    riskState.dailyLossPct  += Math.abs(pnlPercent);
  } else if (outcome === "WIN") {
    riskState.consecutiveWin++;
    riskState.consecutiveLoss = 0;
  } else {
    riskState.consecutiveLoss = 0;
    riskState.consecutiveWin  = 0;
  }
}

/**
 * Hitung trailing stop baru berdasarkan EMA9 saat ini
 * Digunakan setelah TP1 tercapai
 */
function calculateTrailingStop(direction, currentPrice, ema9, atr) {
  if (!config.TRAILING_STOP_ENABLED) return null;
  if (direction === "LONG")  return parseFloat((ema9 - atr * 0.5).toFixed(2));
  if (direction === "SHORT") return parseFloat((ema9 + atr * 0.5).toFixed(2));
  return null;
}

/**
 * Dapatkan snapshot state risiko saat ini
 */
function getRiskSnapshot() {
  checkDailyReset();
  return { ...riskState };
}

module.exports = {
  isTradingAllowed,
  calculatePositionSize,
  calculateDynamicSL,
  calculateTPLevels,
  recordTradeOutcome,
  calculateTrailingStop,
  getRiskSnapshot,
};
