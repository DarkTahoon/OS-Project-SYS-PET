import { MOODS, MOOD_ORDER } from "./moods.js";

/**
 * Controls the 3D Pyramid stage, Thought Bubble, Eye of Horus, mood preview pills,
 * and fluid 3D rotation (continuous hold-to-rotate + smooth drag).
 */
export class PyramidView {
  constructor({ onSelectManualMood }) {
    this.stageEl = document.getElementById("pyramid-stage");
    this.pyramidEl = document.getElementById("pyramid-3d");
    this.leftNav = document.getElementById("left");
    this.rightNav = document.getElementById("right");
    this.thoughtIconEl = document.getElementById("thought-icon");
    this.thoughtTextEl = document.getElementById("thought-text");
    this.asciiEl = document.getElementById("ascii-face");
    this.nameEl = document.getElementById("mood-name");
    this.msgEl = document.getElementById("mood-message");
    this.triggerEl = document.getElementById("mood-trigger-badge");
    this.pillsEl = document.getElementById("mood-pills");
    this.autoBtn = document.getElementById("mood-auto-btn");
    this.onSelectManualMood = onSelectManualMood;

    // Fluid 3D rotation state (degrees)
    this.rotX = -8;
    this.rotY = 0;
    this.holdDir = 0; // -1 left, +1 right, 0 idle
    this.isDragging = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.idlePhase = 0;

    this.#renderPills();
    this.#bindControls();
    this.#startAnimationLoop();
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

  #bindControls() {
    this.autoBtn.addEventListener("click", () => {
      if (this.onSelectManualMood) this.onSelectManualMood(null);
    });

    // Hold left/right for fluid continuous 360-degree spin
    this.leftNav.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      this.holdDir = -1;
    });
    this.rightNav.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      this.holdDir = 1;
    });
    window.addEventListener("pointerup", () => {
      this.holdDir = 0;
      this.isDragging = false;
    });

    // Drag anywhere on stage to inspect all 4 faces smoothly
    this.stageEl.addEventListener("pointerdown", (e) => {
      if (e.target === this.leftNav || e.target === this.rightNav) return;
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });

    window.addEventListener("pointermove", (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.rotY += dx * 0.55;
      this.rotX = Math.max(-28, Math.min(18, this.rotX - dy * 0.35));
    });
  }

  #startAnimationLoop() {
    const tick = () => {
      this.idlePhase += 0.03;

      if (this.holdDir !== 0) {
        this.rotY += this.holdDir * 2.2;
      } else if (!this.isDragging) {
        // Gently ease back toward centered forward-facing angle when released
        this.rotY += (0 - this.rotY) * 0.04;
        this.rotX += (-8 - this.rotX) * 0.05;
      }

      const floatY = Math.sin(this.idlePhase) * 5;
      this.pyramidEl.style.transform =
        `translateY(${floatY.toFixed(2)}px) rotateX(${this.rotX.toFixed(2)}deg) rotateY(${this.rotY.toFixed(2)}deg)`;

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  render(mood, isManualOverride = false) {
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
  }
}
