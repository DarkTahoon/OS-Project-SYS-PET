/**
 * Omar's Voice UI component.
 * Connects to Ziad's voice-processing WebSocket at /api/v1/voice.
 * Sends microphone audio ONLY after explicit user opt-in & permission.
 * Performs NO speech recognition or command interpretation locally.
 */
export class VoiceUI {
  constructor({ config, onNavigatePanel }) {
    this.config = config;
    this.onNavigatePanel = onNavigatePanel;

    this.toggleBtn = document.getElementById("voice-toggle-btn");
    this.pttBtn = document.getElementById("voice-ptt-btn");
    this.dotEl = document.getElementById("voice-dot");
    this.stateEl = document.getElementById("voice-state-text");
    this.cmdEl = document.getElementById("voice-last-cmd");
    this.spokenEl = document.getElementById("voice-spoken-text");
    this.errEl = document.getElementById("voice-error-text");
    this.wakeWordEl = document.getElementById("wake-word-label");

    this.wakeWordEl.textContent = config.wakeWordPlaceholder || "[UNDECIDED]";

    this.enabled = false;
    this.ws = null;
    this.mediaStream = null;
    this.mediaRecorder = null;

    this.toggleBtn.addEventListener("click", () => this.toggle());
    this.pttBtn.addEventListener("pointerdown", () => this.#sendControl("ptt_start"));
    this.pttBtn.addEventListener("pointerup", () => this.#sendControl("ptt_stop"));
    this.pttBtn.addEventListener("pointercancel", () => this.#sendControl("ptt_stop"));
  }

  async toggle() {
    if (this.enabled) {
      this.disable();
    } else {
      await this.enable();
    }
  }

  async enable() {
    this.#clearError();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.#showError("Browser microphone API unavailable (requires localhost or HTTPS).");
      return;
    }

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      this.#showError(`Microphone permission denied: ${err.message}`);
      return;
    }

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${proto}//${window.location.host}${this.config.apiBase}/voice`;

    try {
      this.ws = new WebSocket(wsUrl);
    } catch (err) {
      this.#showError(`Could not open voice WebSocket: ${err.message}`);
      this.#stopMic();
      return;
    }

    this.ws.addEventListener("open", () => {
      this.enabled = true;
      this.toggleBtn.textContent = "Disable Voice";
      this.toggleBtn.classList.add("active");
      this.pttBtn.disabled = false;
      this.#setStatus("listening", "Listening (connected to /api/v1/voice)");
      this.#startAudioStream();
    });

    this.ws.addEventListener("message", (event) => {
      this.#handleServerEvent(event.data);
    });

    this.ws.addEventListener("error", () => {
      this.#showError("Voice WebSocket unavailable (waiting for Ziad's /api/v1/voice service).");
      this.disable();
    });

    this.ws.addEventListener("close", () => {
      if (this.enabled) this.disable();
    });
  }

  disable() {
    this.enabled = false;
    this.toggleBtn.textContent = "Enable Voice";
    this.toggleBtn.classList.remove("active");
    this.pttBtn.disabled = true;

    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      this.mediaRecorder.stop();
    }
    this.mediaRecorder = null;
    this.#stopMic();

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.#setStatus("idle", "Idle (microphone off)");
  }

  #startAudioStream() {
    if (!this.mediaStream || typeof MediaRecorder === "undefined") return;
    this.mediaRecorder = new MediaRecorder(this.mediaStream);
    this.mediaRecorder.addEventListener("dataavailable", (e) => {
      if (e.data.size > 0 && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(e.data);
      }
    });
    this.mediaRecorder.start(250);
  }

  #stopMic() {
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
  }

  #sendControl(action) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        type: action,
        timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, "Z")
      })
    );
  }

  #handleServerEvent(raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    switch (msg.type) {
      case "status":
        this.#setStatus(msg.state || "listening", msg.message || msg.state || "Active");
        break;
      case "wake_word_detected":
        this.#setStatus("wake_detected", `Wake word detected (${msg.wake_word || this.config.wakeWordPlaceholder})`);
        break;
      case "command_recognized":
        this.cmdEl.textContent = msg.command || msg.raw_text || "Recognized";
        if (msg.panel && this.onNavigatePanel) {
          this.onNavigatePanel(msg.panel);
        }
        break;
      case "spoken_response":
        this.#setStatus(msg.status || "speaking", msg.status === "done" ? "Listening" : "Speaking response...");
        if (msg.text) this.spokenEl.textContent = msg.text;
        break;
      case "error":
        this.#showError(msg.message || "Voice module error");
        break;
      default:
        break;
    }
  }

  #setStatus(state, label) {
    this.dotEl.className = `voice-dot ${state}`;
    this.stateEl.textContent = label;
  }

  #showError(message) {
    this.#setStatus("error", "Voice error");
    this.errEl.textContent = message;
    this.errEl.classList.remove("hidden");
  }

  #clearError() {
    this.errEl.textContent = "";
    this.errEl.classList.add("hidden");
  }
}
