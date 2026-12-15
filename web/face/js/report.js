import { DEFAULT_CONFIG } from "./config.js";

async function loadLastHourMetrics() {
  try {
    const res = await fetch(`${DEFAULT_CONFIG.apiBase}/metrics?window=1h`, { cache: "no-store" });
    if (res.ok) {
      const records = await res.json();
      if (Array.isArray(records) && records.length > 0) {
        return { records, mode: "Live" };
      }
    }
  } catch {
    // Fallback to mock sample series when backend is offline
  }

  const now = Date.now();
  const records = Array.from({ length: 12 }, (_, i) => {
    const ts = new Date(now - (11 - i) * 5 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
    const cpu = Math.round(18 + Math.sin(i * 0.7) * 14 + i * 1.2);
    const ram = Math.round(45 + Math.cos(i * 0.5) * 6);
    return {
      timestamp: ts,
      metrics: {
        cpu: { usage_percent: cpu },
        memory: { usage_percent: ram },
        disk: [{ mount: "/", usage_percent: 58 }],
        load: { one: +(cpu / 45).toFixed(2) },
        temperature: { celsius: 48 + (i % 4) }
      }
    };
  });
  return { records, mode: "Mock Preview" };
}

function renderPolyline(points, color) {
  if (points.length === 0) return "";
  const w = 600;
  const h = 160;
  const coords = points
    .map((val, idx) => {
      const x = points.length === 1 ? w / 2 : (idx / (points.length - 1)) * w;
      const y = h - (Math.min(100, Math.max(0, val)) / 100) * (h - 20) + 10;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return `<polyline fill="none" stroke="${color}" stroke-width="2.5" points="${coords}" />`;
}

async function initReport() {
  const { records, mode } = await loadLastHourMetrics();
  const metaEl = document.getElementById("report-meta");
  const summaryEl = document.getElementById("summary-grid");
  const chartEl = document.getElementById("trend-chart");
  const tbodyEl = document.getElementById("report-tbody");

  const generated = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  metaEl.textContent = `Generated: ${generated} · Source: ${mode} (${records.length} samples)`;

  const cpus = records.map((r) => r.metrics?.cpu?.usage_percent ?? 0);
  const rams = records.map((r) => r.metrics?.memory?.usage_percent ?? 0);
  const avgCpu = cpus.length ? (cpus.reduce((a, b) => a + b, 0) / cpus.length).toFixed(1) : "--";
  const maxCpu = cpus.length ? Math.max(...cpus).toFixed(1) : "--";
  const avgRam = rams.length ? (rams.reduce((a, b) => a + b, 0) / rams.length).toFixed(1) : "--";

  summaryEl.innerHTML = `
    <div class="summary-card"><div class="label">Samples (1h)</div><div class="val">${records.length}</div></div>
    <div class="summary-card"><div class="label">Avg CPU</div><div class="val">${avgCpu}%</div></div>
    <div class="summary-card"><div class="label">Peak CPU</div><div class="val">${maxCpu}%</div></div>
    <div class="summary-card"><div class="label">Avg RAM</div><div class="val">${avgRam}%</div></div>
  `;

  chartEl.innerHTML = `
    <line x1="0" y1="90" x2="600" y2="90" stroke="#283146" stroke-dasharray="4 4" />
    ${renderPolyline(cpus, "#f5c542")}
    ${renderPolyline(rams, "#3b82f6")}
  `;

  tbodyEl.innerHTML = records
    .slice()
    .reverse()
    .map((r) => {
      const m = r.metrics || {};
      return `
        <tr>
          <td>${r.timestamp}</td>
          <td>${m.cpu?.usage_percent ?? "--"}%</td>
          <td>${m.memory?.usage_percent ?? "--"}%</td>
          <td>${m.disk?.[0]?.usage_percent ?? "--"}%</td>
          <td>${m.load?.one ?? "--"}</td>
          <td>${m.temperature?.celsius ?? "N/A"}</td>
        </tr>
      `;
    })
    .join("");
}

initReport();
