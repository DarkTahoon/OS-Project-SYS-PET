/**
 * Connects FACE to /api/v1/ HTTP endpoints and /api/v1/events SSE stream.
 * Falls back to schema-accurate mock data when the backend is not running
 * so Omar can test all UI states independently.
 */
export class DataClient {
  constructor(config, onUpdate) {
    this.config = config;
    this.onUpdate = onUpdate;
    this.eventSource = null;
    this.pollTimer = null;
    this.mode = "mock";
    this.state = {
      metricsHistory: [],
      alerts: [],
      predictions: [],
      securityEvents: []
    };
  }

  async start() {
    const liveOk = await this.fetchInitial();
    if (liveOk) {
      this.mode = "live";
      this.#connectSSE();
    } else {
      this.mode = "mock";
      this.#seedMockData();
      this.onUpdate(this.state, this.mode);
      this.pollTimer = setInterval(() => {
        this.#tickMockData();
        this.onUpdate(this.state, this.mode);
      }, this.config.pollIntervalMs);
    }
  }

  stop() {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async fetchInitial() {
    try {
      const base = this.config.apiBase;
      const [mRes, aRes, pRes, sRes] = await Promise.all([
        fetch(`${base}/metrics?limit=30`, { cache: "no-store" }),
        fetch(`${base}/alerts?limit=20`, { cache: "no-store" }),
        fetch(`${base}/predictions?limit=5`, { cache: "no-store" }),
        fetch(`${base}/security-events?limit=10`, { cache: "no-store" })
      ]);

      if (!mRes.ok) return false;

      const metrics = await mRes.json();
      if (!Array.isArray(metrics) || metrics.length === 0) {
        // Backend is up, but data/metrics.jsonl has no records yet:
        // show mock preview until live SSE records arrive.
        this.#connectSSE();
        return false;
      }

      this.state.metricsHistory = metrics;
      this.state.alerts = aRes.ok ? await aRes.json() : [];
      this.state.predictions = pRes.ok ? await pRes.json() : [];
      this.state.securityEvents = sRes.ok ? await sRes.json() : [];
      this.onUpdate(this.state, "live");
      return true;
    } catch {
      return false;
    }
  }

  #connectSSE() {
    const url = `${this.config.apiBase}/events`;
    this.eventSource = new EventSource(url);

    this.eventSource.onmessage = (event) => {
      try {
        const record = JSON.parse(event.data);
        if (this.mode !== "live") {
          this.mode = "live";
          if (this.pollTimer) {
            clearInterval(this.pollTimer);
            this.pollTimer = null;
          }
          this.state.metricsHistory = [];
          this.state.alerts = [];
          this.state.predictions = [];
          this.state.securityEvents = [];
        }
        this.#ingestRecord(record);
        this.onUpdate(this.state, "live");
      } catch (err) {
        console.warn("Malformed SSE event:", err);
      }
    };

    this.eventSource.onerror = () => {
      // EventSource automatically reconnects; keep UI informed if needed
    };
  }

  #ingestRecord(record) {
    if (!record || !record.type) return;
    switch (record.type) {
      case "metrics":
        this.state.metricsHistory = [...this.state.metricsHistory.slice(-59), record];
        break;
      case "alert":
        this.state.alerts = [...this.state.alerts.slice(-49), record];
        break;
      case "prediction":
        this.state.predictions = [...this.state.predictions.slice(-19), record];
        break;
      case "security_event":
        this.state.securityEvents = [...this.state.securityEvents.slice(-19), record];
        break;
      default:
        break;
    }
  }

  #seedMockData() {
    const now = Date.now();
    this.state.metricsHistory = Array.from({ length: 8 }, (_, idx) => {
      const ts = new Date(now - (7 - idx) * 15000).toISOString().replace(/\.\d{3}Z$/, "Z");
      return this.#buildMockMetric(ts, 16 + idx * 2, 44 + idx, 58, 0.55 + idx * 0.04, 48);
    });

    const tsNow = new Date(now).toISOString().replace(/\.\d{3}Z$/, "Z");
    this.state.alerts = [
      {
        schema_version: "1.0",
        timestamp: tsNow,
        host: "omar-laptop",
        type: "alert",
        alert_id: "mock-alert-1",
        severity: "info",
        source: "face",
        message: "Mock mode active — waiting for live /api/v1/events stream."
      }
    ];
    this.state.predictions = [
      {
        schema_version: "1.0",
        timestamp: tsNow,
        host: "omar-laptop",
        type: "prediction",
        prediction_id: "mock-pred-1",
        status: "ok",
        horizon_minutes: 30,
        reason: "CPU and memory trends are stable over the recent window.",
        cpu_usage_percent: 24,
        memory_usage_percent: 48
      }
    ];
    this.state.securityEvents = [];
  }

  #tickMockData() {
    const ts = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    const last = this.state.metricsHistory[this.state.metricsHistory.length - 1];
    const prevCpu = last ? last.metrics.cpu.usage_percent : 20;
    const nextCpu = Math.max(5, Math.min(88, Math.round((prevCpu + (Math.random() * 14 - 7)) * 10) / 10));
    const nextRam = Math.max(25, Math.min(85, Math.round((48 + (Math.random() * 6 - 3)) * 10) / 10));
    const nextRecord = this.#buildMockMetric(ts, nextCpu, nextRam, 59, +(nextCpu / 45).toFixed(2), 49);
    this.state.metricsHistory = [...this.state.metricsHistory.slice(-59), nextRecord];
  }

  #buildMockMetric(timestamp, cpuPct, ramPct, diskPct, loadOne, tempC) {
    const totalMem = 16 * 1024 * 1024 * 1024;
    const usedMem = Math.round((ramPct / 100) * totalMem);
    const totalDisk = 256 * 1024 * 1024 * 1024;
    const usedDisk = Math.round((diskPct / 100) * totalDisk);
    return {
      schema_version: "1.0",
      timestamp,
      host: "omar-laptop",
      type: "metrics",
      metrics: {
        cpu: { usage_percent: cpuPct },
        memory: {
          total_bytes: totalMem,
          used_bytes: usedMem,
          available_bytes: totalMem - usedMem,
          usage_percent: ramPct
        },
        disk: [
          {
            mount: "/",
            total_bytes: totalDisk,
            used_bytes: usedDisk,
            free_bytes: totalDisk - usedDisk,
            usage_percent: diskPct
          }
        ],
        network: [
          {
            interface: "eth0",
            rx_bytes: 12450000,
            tx_bytes: 4820000
          }
        ],
        load: { one: loadOne, five: +(loadOne * 0.9).toFixed(2), fifteen: +(loadOne * 0.85).toFixed(2) },
        temperature: { celsius: tempC }
      }
    };
  }
}
