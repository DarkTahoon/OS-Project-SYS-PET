import { MOODS, MOOD_ORDER } from "./moods.js";

/**
 * Controls the centered 3D Pyramid stage, Thought Bubble, Eye of Horus,
 * live pet vitals readout, and mood preview pills.
 */
export class PyramidView {
  constructor({ onSelectManualMood }) {
    this.stageEl = document.getElementById("pyramid-stage");
    this.thoughtIconEl = document.getElementById("thought-icon");
    this.thoughtTextEl = document.getElementById("thought-text");
    this.asciiEl = document.getElementById("ascii-face");
    this.nameEl = document.getElementById("mood-name");
    this.msgEl = document.getElementById("mood-message");
    this.triggerEl = document.getElementById("mood-trigger-badge");
    this.pillsEl = document.getElementById("mood-pills");
    this.autoBtn = document.getElementById("mood-auto-btn");

    this.petCpuEl = document.getElementById("pet-cpu");
    this.petRamEl = document.getElementById("pet-ram");
    this.petDiskEl = document.getElementById("pet-disk");
    this.petTempEl = document.getElementById("pet-temp");

    this.onSelectManualMood = onSelectManualMood;

    this.#renderPills();
    this.autoBtn.addEventListener("click", () => {
      if (this.onSelectManualMood) this.onSelectManualMood(null);
    });
  }

  #renderPills() {
    this.pillsEl.innerHTML = "";
    for (const key of MOOD_ORDER) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mood-pill";
      btn.dataset.mood = key;
      btn.textContent = MOODS[key].label;
      btn.addEventListener("click", () => {
        if (this.onSelectManualMood) this.onSelectManualMood(key);
      });
      this.pillsEl.appendChild(btn);
    }
  }

  render(mood, isManualOverride = false, latestMetric = null) {
    this.stageEl.dataset.mood = mood.key;
    this.thoughtIconEl.textContent = mood.thoughtIcon;
    this.thoughtTextEl.textContent = mood.thoughtText;
    this.asciiEl.textContent = mood.ascii;
    this.nameEl.textContent = mood.label;
    this.msgEl.textContent = mood.message;
    this.triggerEl.textContent = isManualOverride ? `${mood.trigger} (Preview)` : mood.trigger;
    this.autoBtn.classList.toggle("active", !isManualOverride);

    for (const pill of this.pillsEl.querySelectorAll(".mood-pill")) {
      pill.classList.toggle("current", pill.dataset.mood === mood.key);
    }

    if (latestMetric && latestMetric.metrics) {
      const m = latestMetric.metrics;
      const diskPct = m.disk && m.disk[0] ? `${m.disk[0].usage_percent}%` : "--%";
      const tempC = m.temperature && m.temperature.celsius !== null ? `${m.temperature.celsius}°C` : "VM";
      this.petCpuEl.textContent = `${m.cpu?.usage_percent ?? "--"}%`;
      this.petRamEl.textContent = `${m.memory?.usage_percent ?? "--"}%`;
      this.petDiskEl.textContent = diskPct;
      this.petTempEl.textContent = tempC;
    }
  }
}
