import { loadRuntimeConfig } from "./config.js";
import { MOODS, evaluateMood } from "./moods.js";
import { PyramidView } from "./pyramid-view.js";
import { DataClient } from "./data-client.js";
import { PanelsView } from "./panels.js";
import { VoiceUI } from "./voice-ui.js";
import { Temple3DScene } from "./temple-3d.js";

async function bootstrap() {
  const config = await loadRuntimeConfig();
  let manualMoodKey = null;
  let lowActivitySeconds = 0;
  let lastState = null;

  const badgeEl = document.getElementById("connection-badge");
  const hostEl = document.getElementById("host-name");
  const updatedEl = document.getElementById("last-updated");

  let panelsView = null;
  const templeScene = new Temple3DScene({
    canvas: document.getElementById("temple-canvas"),
    labelsContainer: document.getElementById("obelisk-labels"),
    pyramidWrap: document.querySelector(".center-pyramid-wrap"),
    onSelectPanel: (panel) => {
      if (panelsView) panelsView.focusPanel(panel);
    }
  });

  panelsView = new PanelsView({ templeScene });
  const pyramidView = new PyramidView({
    onSelectManualMood: (key) => {
      manualMoodKey = key;
      if (lastState) renderAll(lastState, dataClient.mode);
    }
  });

  new VoiceUI({
    config,
    onNavigatePanel: (panel) => panelsView.focusPanel(panel)
  });

  function renderAll(state, mode) {
    lastState = state;
    const latestMetric = state.metricsHistory[state.metricsHistory.length - 1];
    const latestPrediction = state.predictions[state.predictions.length - 1];

    // Track sustained low CPU activity for Sleeping mood
    const cpuPct = latestMetric?.metrics?.cpu?.usage_percent;
    if (cpuPct !== undefined && cpuPct <= config.thresholds.sleepMaxCpuPercent) {
      lowActivitySeconds += config.pollIntervalMs / 1000;
    } else {
      lowActivitySeconds = 0;
    }

    const mood = manualMoodKey
      ? MOODS[manualMoodKey]
      : evaluateMood({
          latestMetric,
          securityEvents: state.securityEvents,
          latestPrediction,
          lowActivitySeconds,
          config
        });

    pyramidView.render(mood, Boolean(manualMoodKey), latestMetric);
    panelsView.render(state, config);

    badgeEl.textContent = mode === "live" ? "Mode: Live SSE" : "Mode: Mock Data";
    badgeEl.className = `badge ${mode === "live" ? "live" : "mock"}`;
    if (latestMetric?.host) hostEl.textContent = latestMetric.host;
    if (latestMetric?.timestamp) updatedEl.textContent = `Updated: ${latestMetric.timestamp}`;
  }

  const dataClient = new DataClient(config, renderAll);
  await dataClient.start();
}

bootstrap();
