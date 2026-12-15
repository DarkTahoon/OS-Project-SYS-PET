/**
 * Configurable UI and mood thresholds for SysPet FACE.
 * Values can be overridden at runtime from /api/v1/config so thresholds
 * remain in shared configuration rather than hardcoded in logic.
 */
export const DEFAULT_CONFIG = {
  wakeWordPlaceholder: "[UNDECIDED]",
  pollIntervalMs: 5000,
  thresholds: {
    cpuTiredPercent: 70,
    loadOneTired: 2.0,
    diskHungryPercent: 85,
    tempFeverCelsius: 75,
    // Fallback when running inside a VM where temperature.celsius is null
    vmMemoryFeverPercent: 85,
    sleepIdleSeconds: 300,
    sleepMaxCpuPercent: 5
  },
  apiBase: "/api/v1"
};

export async function loadRuntimeConfig() {
  try {
    const res = await fetch(`${DEFAULT_CONFIG.apiBase}/config`, { cache: "no-store" });
    if (!res.ok) return structuredClone(DEFAULT_CONFIG);
    const remote = await res.json();
    return {
      ...DEFAULT_CONFIG,
      ...remote,
      thresholds: {
        ...DEFAULT_CONFIG.thresholds,
        ...(remote.thresholds || {})
      }
    };
  } catch {
    // Standalone / mock mode when backend API is not running yet
    return structuredClone(DEFAULT_CONFIG);
  }
}
