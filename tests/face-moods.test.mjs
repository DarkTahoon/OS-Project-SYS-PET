import assert from "node:assert/strict";
import { DEFAULT_CONFIG } from "../web/face/js/config.js";
import { evaluateMood } from "../web/face/js/moods.js";

function makeMetric({ cpu = 15, ram = 40, disk = 50, loadOne = 0.5, temp = 45 } = {}) {
  return {
    schema_version: "1.0",
    timestamp: "2026-12-15T10:00:00Z",
    host: "test-host",
    type: "metrics",
    metrics: {
      cpu: { usage_percent: cpu },
      memory: { total_bytes: 1000, used_bytes: ram * 10, available_bytes: 1000 - ram * 10, usage_percent: ram },
      disk: [{ mount: "/", total_bytes: 1000, used_bytes: disk * 10, free_bytes: 1000 - disk * 10, usage_percent: disk }],
      network: [{ interface: "eth0", rx_bytes: 100, tx_bytes: 50 }],
      load: { one: loadOne, five: 0.4, fifteen: 0.3 },
      temperature: { celsius: temp }
    }
  };
}

// 1. Happy (default)
assert.equal(
  evaluateMood({
    latestMetric: makeMetric(),
    securityEvents: [],
    latestPrediction: { status: "ok" },
    lowActivitySeconds: 0,
    config: DEFAULT_CONFIG
  }).key,
  "happy"
);

// 2. Scared (Guard Dog warning overrides all)
assert.equal(
  evaluateMood({
    latestMetric: makeMetric({ cpu: 90 }),
    securityEvents: [{ severity: "critical", message: "SSH brute force" }],
    latestPrediction: { status: "ok" },
    lowActivitySeconds: 0,
    config: DEFAULT_CONFIG
  }).key,
  "scared"
);

// 3. Feverish (real temperature)
assert.equal(
  evaluateMood({
    latestMetric: makeMetric({ temp: 82 }),
    securityEvents: [],
    latestPrediction: { status: "ok" },
    lowActivitySeconds: 0,
    config: DEFAULT_CONFIG
  }).key,
  "feverish"
);

// 4. Feverish (VM fallback when temperature.celsius is null)
assert.equal(
  evaluateMood({
    latestMetric: makeMetric({ temp: null, ram: 90 }),
    securityEvents: [],
    latestPrediction: { status: "ok" },
    lowActivitySeconds: 0,
    config: DEFAULT_CONFIG
  }).key,
  "feverish"
);

// 5. Tired (high CPU or load)
assert.equal(
  evaluateMood({
    latestMetric: makeMetric({ cpu: 78 }),
    securityEvents: [],
    latestPrediction: { status: "ok" },
    lowActivitySeconds: 0,
    config: DEFAULT_CONFIG
  }).key,
  "tired"
);

// 6. Hungry (disk full)
assert.equal(
  evaluateMood({
    latestMetric: makeMetric({ disk: 92 }),
    securityEvents: [],
    latestPrediction: { status: "ok" },
    lowActivitySeconds: 0,
    config: DEFAULT_CONFIG
  }).key,
  "hungry"
);

// 7. Worried (30m Brain prediction warning)
assert.equal(
  evaluateMood({
    latestMetric: makeMetric(),
    securityEvents: [],
    latestPrediction: { status: "warning", reason: "CPU trending up" },
    lowActivitySeconds: 0,
    config: DEFAULT_CONFIG
  }).key,
  "worried"
);

// 7b. Brain clear / insufficient_data must NOT trigger worried
for (const nonWorried of ["clear", "insufficient_data", "ok", "normal"]) {
  assert.equal(
    evaluateMood({
      latestMetric: makeMetric(),
      securityEvents: [],
      latestPrediction: { status: nonWorried, reason: "No issue" },
      lowActivitySeconds: 0,
      config: DEFAULT_CONFIG
    }).key,
    "happy"
  );
}

// 8. Sleeping (sustained low activity)
assert.equal(
  evaluateMood({
    latestMetric: makeMetric({ cpu: 2 }),
    securityEvents: [],
    latestPrediction: { status: "ok" },
    lowActivitySeconds: 305,
    config: DEFAULT_CONFIG
  }).key,
  "sleeping"
);

console.log("All 8 FACE mood evaluation tests passed.");
