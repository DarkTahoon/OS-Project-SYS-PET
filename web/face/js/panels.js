/**
 * Renders live system metrics, last 5 alerts, Brain predictions,
 * Guard Dog security events, and recent measurement history.
 */
function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return "--";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let val = Number(bytes);
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i += 1;
  }
  return `${val.toFixed(1)} ${units[i]}`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export class PanelsView {
  constructor() {
    this.metricsGrid = document.getElementById("metrics-grid");
    this.alertsList = document.getElementById("alerts-list");
    this.alertsCount = document.getElementById("alerts-count");
    this.brainStatus = document.getElementById("brain-status");
    this.brainContent = document.getElementById("brain-content");
    this.securityCount = document.getElementById("security-count");
    this.securityList = document.getElementById("security-list");
    this.historyTbody = document.getElementById("history-tbody");
    this.focusLabel = document.getElementById("panel-focus-label");
    this.activePanel = "status";

    this.#bindTabs();
  }

  #bindTabs() {
    for (const btn of document.querySelectorAll(".tab-btn")) {
      btn.addEventListener("click", () => {
        this.focusPanel(btn.dataset.panel);
      });
    }
  }

  /**
   * Highlights the requested panel/metric (also called by Voice UI on recognized commands).
   */
  focusPanel(panelName) {
    const normalized = String(panelName || "status").toLowerCase();
    this.activePanel = normalized;
    this.focusLabel.textContent = normalized.toUpperCase();

    for (const btn of document.querySelectorAll(".tab-btn")) {
      btn.classList.toggle("active", btn.dataset.panel === normalized);
    }

    for (const tile of this.metricsGrid.querySelectorAll(".metric-tile")) {
      tile.classList.toggle("highlighted", tile.dataset.metric === normalized);
    }

    const scrollTargets = {
      brain: document.getElementById("panel-brain"),
      danger: document.getElementById("panel-danger")
    };
    const target = scrollTargets[normalized] || document.getElementById("panel-metrics");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  render(state, config) {
    const latest = state.metricsHistory[state.metricsHistory.length - 1];
    this.#renderMetrics(latest, config);
    this.#renderAlerts(state.alerts);
    this.#renderBrain(state.predictions);
    this.#renderSecurity(state.securityEvents);
    this.#renderHistory(state.metricsHistory);
  }

  #renderMetrics(record, config) {
    if (!record || !record.metrics) {
      this.metricsGrid.innerHTML = `<div class="subtitle">Waiting for metrics...</div>`;
      return;
    }

    const m = record.metrics;
    const t = config.thresholds;
    const primaryDisk = (m.disk && m.disk[0]) || { mount: "/", usage_percent: 0, free_bytes: 0, total_bytes: 0 };
    const netRx = (m.network || []).reduce((acc, n) => acc + (n.rx_bytes || 0), 0);
    const netTx = (m.network || []).reduce((acc, n) => acc + (n.tx_bytes || 0), 0);
    const tempC = m.temperature ? m.temperature.celsius : null;

    const tiles = [
      {
        key: "cpu",
        label: "CPU Usage",
        value: `${m.cpu?.usage_percent ?? "--"}%`,
        sub: `Load: ${m.load?.one ?? "--"} / ${m.load?.five ?? "--"} / ${m.load?.fifteen ?? "--"}`,
        pct: m.cpu?.usage_percent ?? 0,
        warn: t.cpuTiredPercent
      },
      {
        key: "ram",
        label: "Memory (RAM)",
        value: `${m.memory?.usage_percent ?? "--"}%`,
        sub: `${formatBytes(m.memory?.used_bytes)} / ${formatBytes(m.memory?.total_bytes)}`,
        pct: m.memory?.usage_percent ?? 0,
        warn: t.vmMemoryFeverPercent
      },
      {
        key: "disk",
        label: `Disk (${primaryDisk.mount})`,
        value: `${primaryDisk.usage_percent}%`,
        sub: `Free: ${formatBytes(primaryDisk.free_bytes)}`,
        pct: primaryDisk.usage_percent,
        warn: t.diskHungryPercent
      },
      {
        key: "network",
        label: "Network I/O",
        value: `${formatBytes(netRx)}`,
        sub: `RX total · TX ${formatBytes(netTx)}`,
        pct: null
      },
      {
        key: "temperature",
        label: "Temperature",
        value: tempC !== null && tempC !== undefined ? `${tempC} °C` : "N/A (VM)",
        sub: tempC !== null && tempC !== undefined ? `Fever >= ${t.tempFeverCelsius}°C` : `VM fallback: RAM >= ${t.vmMemoryFeverPercent}%`,
        pct: tempC !== null && tempC !== undefined ? Math.min(100, tempC) : null,
        warn: t.tempFeverCelsius
      }
    ];

    this.metricsGrid.innerHTML = tiles
      .map((tile) => {
        const cls = this.activePanel === tile.key ? "metric-tile highlighted" : "metric-tile";
        let barHtml = "";
        if (tile.pct !== null) {
          const level = tile.pct >= tile.warn ? "crit" : tile.pct >= tile.warn * 0.8 ? "warn" : "";
          barHtml = `<div class="progress-track"><div class="progress-fill ${level}" style="width:${Math.min(100, Math.max(0, tile.pct))}%"></div></div>`;
        }
        return `
          <div class="${cls}" data-metric="${tile.key}">
            <div class="metric-label">${escapeHtml(tile.label)}</div>
            <div class="metric-value">${escapeHtml(tile.value)}</div>
            <div class="metric-sub">${escapeHtml(tile.sub)}</div>
            ${barHtml}
          </div>
        `;
      })
      .join("");

    for (const el of this.metricsGrid.querySelectorAll(".metric-tile")) {
      el.addEventListener("click", () => this.focusPanel(el.dataset.metric));
    }
  }

  #renderAlerts(alerts) {
    // Assignment minimum requirement: show the last 5 alerts
    const lastFive = (alerts || []).slice(-5).reverse();
    this.alertsCount.textContent = `${(alerts || []).length} total`;

    if (lastFive.length === 0) {
      this.alertsList.innerHTML = `<li class="list-item">No alerts recorded.</li>`;
      return;
    }

    this.alertsList.innerHTML = lastFive
      .map(
        (a) => `
        <li class="list-item ${escapeHtml(a.severity || "info")}">
          <div class="item-meta">
            <span>${escapeHtml(a.source || "system")} &middot; ${escapeHtml(a.severity || "info")}</span>
            <span>${escapeHtml(a.timestamp || "")}</span>
          </div>
          <div>${escapeHtml(a.message || "")}</div>
        </li>
      `
      )
      .join("");
  }

  #renderBrain(predictions) {
    const latest = (predictions || [])[predictions.length - 1];
    if (!latest) {
      this.brainStatus.textContent = "Waiting";
      this.brainContent.innerHTML = `<div class="list-item">No 30-minute predictions published yet.</div>`;
      return;
    }

    this.brainStatus.textContent = `${latest.status || "ok"} (${latest.horizon_minutes || 30}m)`;
    const sev = latest.status === "ok" || latest.status === "normal" ? "info" : "warning";
    this.brainContent.innerHTML = `
      <div class="list-item ${sev}">
        <div class="item-meta">
          <span>Horizon: ${escapeHtml(latest.horizon_minutes ?? 30)} min</span>
          <span>${escapeHtml(latest.timestamp || "")}</span>
        </div>
        <div>${escapeHtml(latest.reason || "No explanation provided.")}</div>
      </div>
    `;
  }

  #renderSecurity(events) {
    const recent = (events || []).slice(-5).reverse();
    this.securityCount.textContent = `${(events || []).length} events`;

    if (recent.length === 0) {
      this.securityList.innerHTML = `<li class="list-item">Guard Dog reports no suspicious activity.</li>`;
      return;
    }

    this.securityList.innerHTML = recent
      .map(
        (ev) => `
        <li class="list-item ${escapeHtml(ev.severity || "warning")}">
          <div class="item-meta">
            <span>${escapeHtml(ev.source || "guarddog")} &middot; ${escapeHtml(ev.severity || "warning")}</span>
            <span>${escapeHtml(ev.timestamp || "")}</span>
          </div>
          <div>${escapeHtml(ev.message || "")}</div>
        </li>
      `
      )
      .join("");
  }

  #renderHistory(history) {
    const rows = (history || []).slice(-8).reverse();
    if (rows.length === 0) {
      this.historyTbody.innerHTML = `<tr><td colspan="6" class="subtitle">No historical measurements yet.</td></tr>`;
      return;
    }

    this.historyTbody.innerHTML = rows
      .map((r) => {
        const m = r.metrics || {};
        const diskPct = m.disk && m.disk[0] ? m.disk[0].usage_percent : "--";
        const temp = m.temperature && m.temperature.celsius !== null ? m.temperature.celsius : "N/A";
        return `
          <tr>
            <td>${escapeHtml(r.timestamp)}</td>
            <td>${escapeHtml(m.cpu?.usage_percent ?? "--")}%</td>
            <td>${escapeHtml(m.memory?.usage_percent ?? "--")}%</td>
            <td>${escapeHtml(diskPct)}%</td>
            <td>${escapeHtml(m.load?.one ?? "--")}</td>
            <td>${escapeHtml(temp)}</td>
          </tr>
        `;
      })
      .join("");
  }
}
