/**
 * Renders instant-switch tabbed views inside #tab-view (zero scrolling).
 * Voice commands call focusPanel(panelName) to open the matching tab immediately.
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
    this.tabView = document.getElementById("tab-view");
    this.drawer = document.getElementById("stats-drawer");
    this.drawerCloseBtn = document.getElementById("drawer-close-btn");
    this.activePanel = "status";
    this.lastState = null;
    this.lastConfig = null;
    this.#bindTabs();
  }

  #bindTabs() {
    for (const btn of document.querySelectorAll(".tab-btn")) {
      btn.addEventListener("click", () => {
        this.focusPanel(btn.dataset.panel);
      });
    }
    if (this.drawerCloseBtn) {
      this.drawerCloseBtn.addEventListener("click", () => this.closeDrawer());
    }
    if (this.drawer) {
      this.drawer.addEventListener("click", (e) => {
        if (e.target === this.drawer) this.closeDrawer();
      });
    }
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.closeDrawer();
    });
  }

  closeDrawer() {
    if (this.drawer) this.drawer.classList.add("hidden");
    for (const btn of document.querySelectorAll(".tab-btn")) {
      btn.classList.remove("active");
    }
  }

  /**
   * Immediately opens the Obelisk detail drawer to the requested panel (also called by Voice UI).
   */
  focusPanel(panelName) {
    const valid = ["status", "cpu", "ram", "disk", "network", "temperature", "brain", "danger"];
    const normalized = String(panelName || "status").toLowerCase();
    this.activePanel = valid.includes(normalized) ? normalized : "status";

    for (const btn of document.querySelectorAll(".tab-btn")) {
      btn.classList.toggle("active", btn.dataset.panel === this.activePanel);
    }

    if (this.drawer) this.drawer.classList.remove("hidden");

    if (this.lastState && this.lastConfig) {
      this.render(this.lastState, this.lastConfig, true);
    }
  }

  render(state, config, animate = false) {
    this.lastState = state;
    this.lastConfig = config;
    this.#updateObeliskBadges(state);

    if (animate) {
      this.tabView.classList.remove("tab-enter");
      void this.tabView.offsetWidth;
      this.tabView.classList.add("tab-enter");
    }

    const latest = state.metricsHistory[state.metricsHistory.length - 1];
    switch (this.activePanel) {
      case "cpu":
        this.tabView.innerHTML = this.#renderCpuTab(latest, state.metricsHistory, config);
        break;
      case "ram":
        this.tabView.innerHTML = this.#renderRamTab(latest, state.metricsHistory, config);
        break;
      case "disk":
        this.tabView.innerHTML = this.#renderDiskTab(latest, config);
        break;
      case "network":
        this.tabView.innerHTML = this.#renderNetworkTab(latest, state.metricsHistory);
        break;
      case "temperature":
        this.tabView.innerHTML = this.#renderTempTab(latest, state.metricsHistory, config);
        break;
      case "brain":
        this.tabView.innerHTML = this.#renderBrainTab(state.predictions);
        break;
      case "danger":
        this.tabView.innerHTML = this.#renderDangerTab(state.securityEvents, state.alerts);
        break;
      case "status":
      default:
        this.tabView.innerHTML = this.#renderStatusTab(latest, state, config);
        this.#bindOverviewClicks();
        break;
    }
  }

  #updateObeliskBadges(state) {
    const latest = state.metricsHistory[state.metricsHistory.length - 1];
    const m = latest?.metrics;
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    const setFill = (panel, pct) => {
      const shaft = document.querySelector(`.obelisk[data-panel="${panel}"] .obelisk-shaft`);
      if (shaft) {
        const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
        shaft.style.setProperty("--fill", `${clamped.toFixed(0)}%`);
      }
    };

    if (m) {
      const cpuPct = m.cpu?.usage_percent ?? 0;
      const ramPct = m.memory?.usage_percent ?? 0;
      const diskPct = m.disk && m.disk[0] ? m.disk[0].usage_percent : 0;
      const tempC = m.temperature && m.temperature.celsius !== null ? m.temperature.celsius : null;
      const rates = this.#computeNetRates(state.metricsHistory);
      const moodLabel = document.getElementById("mood-name")?.textContent || "Live";

      setText("ob-stat-status", moodLabel);
      setText("ob-stat-cpu", `${cpuPct}%`);
      setText("ob-stat-ram", `${ramPct}%`);
      setText("ob-stat-disk", `${diskPct}%`);
      setText("ob-stat-network", `${rates.rxKbps.toFixed(1)} KB/s`);
      setText("ob-stat-temperature", tempC !== null ? `${tempC}°C` : "VM");

      setFill("status", Math.max(cpuPct, ramPct, diskPct));
      setFill("cpu", cpuPct);
      setFill("ram", ramPct);
      setFill("disk", diskPct);
      setFill("network", Math.min(100, rates.rxKbps + rates.txKbps));
      setFill("temperature", tempC !== null ? (tempC / 80) * 100 : ramPct);
    }

    const latestPred = (state.predictions || [])[state.predictions.length - 1];
    const predStatus = latestPred?.status || "ok";
    setText("ob-stat-brain", predStatus);
    setFill("brain", predStatus === "warning" || predStatus === "critical" ? 85 : 25);

    const secCount = (state.securityEvents || []).filter(
      (ev) => ev && ev.severity !== "info" && ev.severity !== "resolved"
    ).length;
    setText("ob-stat-danger", `${secCount}`);
    setFill("danger", secCount > 0 ? Math.min(100, 35 + secCount * 20) : 0);
    const dangerBtn = document.querySelector('.obelisk[data-panel="danger"]');
    if (dangerBtn) dangerBtn.classList.toggle("has-alert", secCount > 0);
  }

  #bindOverviewClicks() {
    for (const el of this.tabView.querySelectorAll(".metric-tile[data-metric]")) {
      el.addEventListener("click", () => this.focusPanel(el.dataset.metric));
    }
  }

  #progressBar(pct, warnThreshold) {
    if (pct === null || pct === undefined) return "";
    const level = pct >= warnThreshold ? "crit" : pct >= warnThreshold * 0.8 ? "warn" : "";
    return `<div class="progress-track"><div class="progress-fill ${level}" style="width:${Math.min(100, Math.max(0, pct))}%"></div></div>`;
  }

  #computeNetRates(history) {
    if (!Array.isArray(history) || history.length < 2) return { rxKbps: 0, txKbps: 0 };
    const prev = history[history.length - 2];
    const curr = history[history.length - 1];
    const dt = Math.max(1, (Date.parse(curr.timestamp) - Date.parse(prev.timestamp)) / 1000);
    const sum = (rec, key) => (rec?.metrics?.network || []).reduce((a, n) => a + (n[key] || 0), 0);
    const rxKbps = Math.max(0, (sum(curr, "rx_bytes") - sum(prev, "rx_bytes")) / 1024 / dt);
    const txKbps = Math.max(0, (sum(curr, "tx_bytes") - sum(prev, "tx_bytes")) / 1024 / dt);
    return { rxKbps, txKbps };
  }

  #renderStatusTab(record, state, config) {
    if (!record || !record.metrics) {
      return `<h2><span>System Status</span></h2><p class="subtitle">Waiting for metrics...</p>`;
    }
    const m = record.metrics;
    const t = config.thresholds;
    const disk = (m.disk && m.disk[0]) || { mount: "/", usage_percent: 0, free_bytes: 0 };
    const netRx = (m.network || []).reduce((acc, n) => acc + (n.rx_bytes || 0), 0);
    const netTx = (m.network || []).reduce((acc, n) => acc + (n.tx_bytes || 0), 0);
    const rates = this.#computeNetRates(state.metricsHistory);
    const tempC = m.temperature ? m.temperature.celsius : null;
    const lastFiveAlerts = (state.alerts || []).slice(-5).reverse();
    const latestPred = (state.predictions || [])[state.predictions.length - 1];

    return `
      <h2><span>System Status Overview</span><span class="subtitle">Click any card to inspect</span></h2>
      <div class="metrics-grid">
        <div class="metric-tile" data-metric="cpu">
          <div class="metric-label">CPU Usage</div>
          <div class="metric-value">${escapeHtml(m.cpu?.usage_percent ?? "--")}%</div>
          <div class="metric-sub">Load: ${escapeHtml(m.load?.one ?? "--")} / ${escapeHtml(m.load?.five ?? "--")}</div>
          ${this.#progressBar(m.cpu?.usage_percent ?? 0, t.cpuTiredPercent)}
        </div>
        <div class="metric-tile" data-metric="ram">
          <div class="metric-label">Memory (RAM)</div>
          <div class="metric-value">${escapeHtml(m.memory?.usage_percent ?? "--")}%</div>
          <div class="metric-sub">${formatBytes(m.memory?.used_bytes)} / ${formatBytes(m.memory?.total_bytes)}</div>
          ${this.#progressBar(m.memory?.usage_percent ?? 0, t.vmMemoryFeverPercent)}
        </div>
        <div class="metric-tile" data-metric="disk">
          <div class="metric-label">Disk (${escapeHtml(disk.mount)})</div>
          <div class="metric-value">${escapeHtml(disk.usage_percent)}%</div>
          <div class="metric-sub">Free: ${formatBytes(disk.free_bytes)}</div>
          ${this.#progressBar(disk.usage_percent, t.diskHungryPercent)}
        </div>
        <div class="metric-tile" data-metric="network">
          <div class="metric-label">Network I/O</div>
          <div class="metric-value">${rates.rxKbps.toFixed(1)} KB/s</div>
          <div class="metric-sub">Total RX ${formatBytes(netRx)} &middot; TX ${formatBytes(netTx)}</div>
        </div>
        <div class="metric-tile" data-metric="temperature">
          <div class="metric-label">Temperature</div>
          <div class="metric-value">${tempC !== null && tempC !== undefined ? `${escapeHtml(tempC)} °C` : "N/A (VM)"}</div>
          <div class="metric-sub">${tempC !== null ? `Fever >= ${t.tempFeverCelsius}°C` : `VM fallback: RAM >= ${t.vmMemoryFeverPercent}%`}</div>
          ${tempC !== null ? this.#progressBar(tempC, t.tempFeverCelsius) : ""}
        </div>
      </div>

      <div class="split-grid" style="margin-top: 14px;">
        <div>
          <h3>Last 5 Alerts (${(state.alerts || []).length})</h3>
          <ul class="list-items">
            ${lastFiveAlerts.length === 0
              ? `<li class="list-item">No alerts recorded.</li>`
              : lastFiveAlerts.map((a) => `
                <li class="list-item ${escapeHtml(a.severity || "info")}">
                  <div class="item-meta"><span>${escapeHtml(a.source)} &middot; ${escapeHtml(a.severity)}</span><span>${escapeHtml(a.timestamp)}</span></div>
                  <div>${escapeHtml(a.message)}</div>
                </li>`).join("")}
          </ul>
        </div>
        <div>
          <h3>Brain (30m) &amp; Guard Dog</h3>
          <div class="list-items">
            <div class="list-item ${latestPred && (latestPred.status === "warning" || latestPred.status === "critical") ? "warning" : "info"}">
              <div class="item-meta"><span>Brain Prediction</span><span>${escapeHtml(latestPred?.status ?? "waiting")}</span></div>
              <div>${escapeHtml(latestPred?.reason ?? "No predictions published yet.")}</div>
            </div>
            <div class="list-item ${(state.securityEvents || []).length > 0 ? "critical" : "info"}">
              <div class="item-meta"><span>Guard Dog</span><span>${(state.securityEvents || []).length} events</span></div>
              <div>${(state.securityEvents || []).length === 0 ? "No suspicious activity detected." : escapeHtml(state.securityEvents[state.securityEvents.length - 1].message)}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  #renderCpuTab(record, history, config) {
    const m = record?.metrics || {};
    const cpu = m.cpu?.usage_percent ?? 0;
    const t = config.thresholds;
    const rows = (history || []).slice(-6).reverse();
    return `
      <h2><span>CPU &amp; Load Average</span><span class="subtitle">Tired threshold: ${t.cpuTiredPercent}% / Load ${t.loadOneTired}</span></h2>
      <div class="metrics-grid">
        <div class="metric-tile" data-metric="cpu"><div class="metric-label">CPU Usage</div><div class="metric-value">${escapeHtml(cpu)}%</div>${this.#progressBar(cpu, t.cpuTiredPercent)}</div>
        <div class="metric-tile" data-metric="cpu"><div class="metric-label">Load (1m)</div><div class="metric-value">${escapeHtml(m.load?.one ?? "--")}</div><div class="metric-sub">5m: ${escapeHtml(m.load?.five ?? "--")} &middot; 15m: ${escapeHtml(m.load?.fifteen ?? "--")}</div></div>
      </div>
      <h3 style="margin-top:14px;">Recent CPU Samples</h3>
      <table class="history-table">
        <thead><tr><th>Time (UTC)</th><th>CPU %</th><th>Load 1m</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td>${escapeHtml(r.timestamp)}</td><td>${escapeHtml(r.metrics?.cpu?.usage_percent ?? "--")}%</td><td>${escapeHtml(r.metrics?.load?.one ?? "--")}</td></tr>`).join("")}</tbody>
      </table>
    `;
  }

  #renderRamTab(record, history, config) {
    const mem = record?.metrics?.memory || {};
    const pct = mem.usage_percent ?? 0;
    const t = config.thresholds;
    const rows = (history || []).slice(-6).reverse();
    return `
      <h2><span>Memory (RAM)</span><span class="subtitle">VM Fever fallback: ${t.vmMemoryFeverPercent}%</span></h2>
      <div class="metrics-grid">
        <div class="metric-tile" data-metric="ram"><div class="metric-label">RAM Usage</div><div class="metric-value">${escapeHtml(pct)}%</div>${this.#progressBar(pct, t.vmMemoryFeverPercent)}</div>
        <div class="metric-tile" data-metric="ram"><div class="metric-label">Used / Total</div><div class="metric-value">${formatBytes(mem.used_bytes)}</div><div class="metric-sub">Available: ${formatBytes(mem.available_bytes)} of ${formatBytes(mem.total_bytes)}</div></div>
      </div>
      <h3 style="margin-top:14px;">Recent Memory Samples</h3>
      <table class="history-table">
        <thead><tr><th>Time (UTC)</th><th>RAM %</th><th>Used</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td>${escapeHtml(r.timestamp)}</td><td>${escapeHtml(r.metrics?.memory?.usage_percent ?? "--")}%</td><td>${formatBytes(r.metrics?.memory?.used_bytes)}</td></tr>`).join("")}</tbody>
      </table>
    `;
  }

  #renderDiskTab(record, config) {
    const disks = record?.metrics?.disk || [];
    const t = config.thresholds;
    return `
      <h2><span>Storage &amp; Mounts</span><span class="subtitle">Hungry threshold: ${t.diskHungryPercent}%</span></h2>
      <div class="metrics-grid">
        ${disks.length === 0 ? `<div class="subtitle">No disk measurements.</div>` : disks.map((d) => `
          <div class="metric-tile" data-metric="disk">
            <div class="metric-label">Mount ${escapeHtml(d.mount)}</div>
            <div class="metric-value">${escapeHtml(d.usage_percent)}%</div>
            <div class="metric-sub">Free ${formatBytes(d.free_bytes)} / ${formatBytes(d.total_bytes)}</div>
            ${this.#progressBar(d.usage_percent, t.diskHungryPercent)}
          </div>`).join("")}
      </div>
    `;
  }

  #renderNetworkTab(record, history) {
    const nets = record?.metrics?.network || [];
    const rates = this.#computeNetRates(history);
    return `
      <h2><span>Network Interfaces</span><span class="subtitle">Live: ${rates.rxKbps.toFixed(1)} KB/s down &middot; ${rates.txKbps.toFixed(1)} KB/s up</span></h2>
      <div class="metrics-grid">
        ${nets.length === 0 ? `<div class="subtitle">No network interfaces reported.</div>` : nets.map((n) => `
          <div class="metric-tile" data-metric="network">
            <div class="metric-label">${escapeHtml(n.interface)}</div>
            <div class="metric-value">${formatBytes(n.rx_bytes)}</div>
            <div class="metric-sub">RX total &middot; TX ${formatBytes(n.tx_bytes)}</div>
          </div>`).join("")}
      </div>
    `;
  }

  #renderTempTab(record, history, config) {
    const temp = record?.metrics?.temperature?.celsius;
    const t = config.thresholds;
    const rows = (history || []).slice(-6).reverse();
    return `
      <h2><span>Temperature</span><span class="subtitle">Feverish threshold: ${t.tempFeverCelsius}°C</span></h2>
      <div class="metrics-grid">
        <div class="metric-tile" data-metric="temperature">
          <div class="metric-label">CPU Sensor</div>
          <div class="metric-value">${temp !== null && temp !== undefined ? `${escapeHtml(temp)} °C` : "N/A (VM)"}</div>
          <div class="metric-sub">${temp !== null && temp !== undefined ? `Healthy below ${t.tempFeverCelsius}°C` : `VM fallback active: RAM >= ${t.vmMemoryFeverPercent}%`}</div>
          ${temp !== null && temp !== undefined ? this.#progressBar(temp, t.tempFeverCelsius) : ""}
        </div>
      </div>
      <h3 style="margin-top:14px;">Recent Temperature Samples</h3>
      <table class="history-table">
        <thead><tr><th>Time (UTC)</th><th>Temp (&deg;C)</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td>${escapeHtml(r.timestamp)}</td><td>${r.metrics?.temperature?.celsius ?? "N/A"}</td></tr>`).join("")}</tbody>
      </table>
    `;
  }

  #renderBrainTab(predictions) {
    const list = (predictions || []).slice(-5).reverse();
    return `
      <h2><span>Brain — 30-Minute Predictions</span><span class="subtitle">${list.length} records</span></h2>
      <div class="list-items">
        ${list.length === 0
          ? `<div class="list-item">No 30-minute predictions published yet.</div>`
          : list.map((p) => `
            <div class="list-item ${p.status === "warning" || p.status === "critical" ? "warning" : "info"}">
              <div class="item-meta"><span>Status: ${escapeHtml(p.status)} (${escapeHtml(p.horizon_minutes ?? 30)}m)</span><span>${escapeHtml(p.timestamp)}</span></div>
              <div>${escapeHtml(p.reason)}</div>
            </div>`).join("")}
      </div>
    `;
  }

  #renderDangerTab(securityEvents, alerts) {
    const events = (securityEvents || []).slice(-5).reverse();
    const lastFive = (alerts || []).slice(-5).reverse();
    return `
      <h2><span>Guard Dog &amp; Security Alerts</span><span class="subtitle">${events.length} security events</span></h2>
      <div class="split-grid">
        <div>
          <h3>Security Events</h3>
          <ul class="list-items">
            ${events.length === 0
              ? `<li class="list-item">Guard Dog reports no suspicious activity.</li>`
              : events.map((ev) => `
                <li class="list-item ${escapeHtml(ev.severity || "warning")}">
                  <div class="item-meta"><span>${escapeHtml(ev.source)} &middot; ${escapeHtml(ev.severity)}</span><span>${escapeHtml(ev.timestamp)}</span></div>
                  <div>${escapeHtml(ev.message)}</div>
                </li>`).join("")}
          </ul>
        </div>
        <div>
          <h3>Last 5 Alerts</h3>
          <ul class="list-items">
            ${lastFive.length === 0
              ? `<li class="list-item">No alerts recorded.</li>`
              : lastFive.map((a) => `
                <li class="list-item ${escapeHtml(a.severity || "info")}">
                  <div class="item-meta"><span>${escapeHtml(a.source)} &middot; ${escapeHtml(a.severity)}</span><span>${escapeHtml(a.timestamp)}</span></div>
                  <div>${escapeHtml(a.message)}</div>
                </li>`).join("")}
          </ul>
        </div>
      </div>
    `;
  }
}
