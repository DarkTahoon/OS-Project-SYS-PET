/**
 * Seven required SysPet moods, ASCII faces, messages, and priority evaluation.
 * Priority: scared > feverish > tired > hungry > worried > sleeping > happy.
 */
export const MOODS = {
  happy: {
    key: "happy",
    label: "Happy",
    ascii: "(^_^)",
    thoughtIcon: "✨",
    thoughtText: "All calm!",
    message: "All systems calm inside the pyramid.",
    trigger: "All metrics normal"
  },
  tired: {
    key: "tired",
    label: "Tired",
    ascii: "(-_-)z",
    thoughtIcon: "🪫",
    thoughtText: "Need a break...",
    message: "The pyramid stones feel heavy. CPU or load is high.",
    trigger: "High CPU / Load"
  },
  hungry: {
    key: "hungry",
    label: "Hungry",
    ascii: "(o_o)~",
    thoughtIcon: "🍗",
    thoughtText: "Feed me disk!",
    message: "Storage chambers are filling up. Feed me free disk space.",
    trigger: "Low Free Disk"
  },
  feverish: {
    key: "feverish",
    label: "Feverish",
    ascii: "(>_<)",
    thoughtIcon: "🔥",
    thoughtText: "Too hot in here!",
    message: "Desert heat! CPU temperature (or VM memory pressure) is high.",
    trigger: "High Temp / VM Pressure"
  },
  scared: {
    key: "scared",
    label: "Scared",
    ascii: "(O_O)!",
    thoughtIcon: "🚨",
    thoughtText: "Who's there?!",
    message: "The Eye of Horus spotted suspicious activity!",
    trigger: "Guard Dog Alert"
  },
  worried: {
    key: "worried",
    label: "Worried",
    ascii: "(._.)?",
    thoughtIcon: "📉",
    thoughtText: "Trouble in 30m?",
    message: "The Brain predicts a problem within the next 30 minutes.",
    trigger: "30m Brain Prediction"
  },
  sleeping: {
    key: "sleeping",
    label: "Sleeping",
    ascii: "(u_u)",
    thoughtIcon: "🌙",
    thoughtText: "Zzz...",
    message: "The desert is quiet. Resting in low-activity mode.",
    trigger: "Sustained Inactivity"
  }
};

export const MOOD_ORDER = [
  "happy",
  "tired",
  "hungry",
  "feverish",
  "scared",
  "worried",
  "sleeping"
];

/**
 * Computes the active mood from standardized metrics, security events,
 * predictions, and low-activity duration.
 */
export function evaluateMood({ latestMetric, securityEvents, latestPrediction, lowActivitySeconds, config }) {
  const t = config.thresholds;

  // 1. Scared: any active warning/critical security event from Guard Dog
  const activeSecurity = (securityEvents || []).some(
    (ev) => ev && ev.severity !== "info" && ev.severity !== "resolved"
  );
  if (activeSecurity) {
    return MOODS.scared;
  }

  if (!latestMetric || !latestMetric.metrics) {
    return MOODS.happy;
  }

  const m = latestMetric.metrics;

  // 2. Feverish: CPU temp above threshold, or VM fallback when temperature is null
  const tempC = m.temperature ? m.temperature.celsius : null;
  if (tempC !== null && tempC !== undefined) {
    if (tempC >= t.tempFeverCelsius) return MOODS.feverish;
  } else if (m.memory && m.memory.usage_percent >= t.vmMemoryFeverPercent) {
    return MOODS.feverish;
  }

  // 3. Tired: CPU usage or 1-minute load average exceeds threshold
  const cpuPct = m.cpu ? m.cpu.usage_percent : 0;
  const loadOne = m.load ? m.load.one : 0;
  if (cpuPct >= t.cpuTiredPercent || loadOne >= t.loadOneTired) {
    return MOODS.tired;
  }

  // 4. Hungry: any mounted disk exceeds usage threshold
  const diskFull = (m.disk || []).some((d) => d.usage_percent >= t.diskHungryPercent);
  if (diskFull) {
    return MOODS.hungry;
  }

  // 5. Worried: Brain predicts trouble within 30 minutes (warning/critical only;
  // "ok", "normal", "clear", and "insufficient_data" are non-worried states)
  if (
    latestPrediction &&
    (latestPrediction.status === "warning" || latestPrediction.status === "critical")
  ) {
    return MOODS.worried;
  }

  // 6. Sleeping: sustained low CPU activity for configured idle period
  if (lowActivitySeconds >= t.sleepIdleSeconds) {
    return MOODS.sleeping;
  }

  // 7. Happy: default
  return MOODS.happy;
}
