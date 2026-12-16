/**
 * Omar's Voice UI component.
 * Connects to Ziad's voice-processing WebSocket at /api/v1/voice.
 * Sends audio.config + mono 16 kHz PCM s16le chunks ONLY after explicit user opt-in.
 * Performs NO speech recognition or command interpretation locally.
 */
const COMMAND_TO_PANEL = {
  status: "status",
  security: "danger",
  predictions: "brain",
  cpu: "cpu",
  memory: "ram",
  temperature: "temperature",
  disk: "disk",
  network: "network"
};

function downsampleTo16kInt16(float32Samples, inputSampleRate) {
  const targetRate = 16000;
  if (inputSampleRate === targetRate) {
    const out = new Int16Array(float32Samples.length);
    for (let i = 0; i < float32Samples.length; i += 1) {
      const s = Math.max(-1, Math.min(1, float32Samples[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out.buffer;
  }

  const ratio = inputSampleRate / targetRate;
  const newLength = Math.round(float32Samples.length / ratio);
  const out = new Int16Array(newLength);
  for (let i = 0; i < newLength; i += 1) {
    const idx = Math.min(float32Samples.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, float32Samples[idx]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out.buffer;
}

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
    this.pttActive = false;
    this.pttOnly = false;
    this.isSpeaking = false;
    this.reportModal = document.getElementById("report-modal");
    this.reportFrame = document.getElementById("report-frame");
    this.reportCloseBtn = document.getElementById("report-close-btn");
    this.enableAttempt = 0;

    if (this.reportCloseBtn) {
      this.reportCloseBtn.addEventListener("click", () => this.#closeReportModal());
    }
    this.ws = null;
    this.mediaStream = null;
    this.audioCtx = null;
    this.processor = null;
    this.sourceNode = null;

    this.toggleBtn.addEventListener("click", () => this.toggle());
    this.pttBtn.addEventListener("pointerdown", () => this.#startPtt());
    this.pttBtn.addEventListener("pointerup", () => this.#stopPtt());
    this.pttBtn.addEventListener("pointercancel", () => this.#stopPtt());
    this.pttBtn.addEventListener("pointerleave", () => {
      if (this.pttActive) this.#stopPtt();
    });
  }

  async toggle() {
    if (this.enabled) {
      this.disable();
    } else {
      await this.enable();
    }
  }

  async enable({ pttOnly = false } = {}) {
    const attempt = ++this.enableAttempt;
    this.pttOnly = pttOnly;
    this.#clearError();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.pttOnly = false;
      this.#showError("Browser microphone API unavailable (requires localhost or HTTPS).");
      return;
    }

    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }
      });
      if (attempt !== this.enableAttempt || (pttOnly && !this.pttActive)) {
        for (const track of mediaStream.getTracks()) track.stop();
        return;
      }
      this.mediaStream = mediaStream;
    } catch (err) {
      if (attempt === this.enableAttempt) {
        this.pttOnly = false;
        this.#showError(`Microphone permission denied: ${err.message}`);
      }
      return;
    }

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const modeQuery = pttOnly ? "?mode=ptt" : "";
    const wsUrl = `${proto}//${window.location.host}${this.config.apiBase}/voice${modeQuery}`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      ws.addEventListener("open", () => {
        if (attempt !== this.enableAttempt || (pttOnly && !this.pttActive)) {
          ws.close();
          if (this.ws === ws) this.disable();
          return;
        }
        this.enabled = true;
        this.toggleBtn.textContent = "Disable Voice";
        this.toggleBtn.classList.add("active");

        // Required first JSON frame per shared/schemas/voice-audio-config.schema.json
        ws.send(
          JSON.stringify({
            type: "audio.config",
            sample_rate_hz: 16000,
            channels: 1,
            encoding: "pcm_s16le"
          })
        );

        this.#setStatus("listening", pttOnly ? "PTT active — speak command" : "Listening (connected to /api/v1/voice)");
        this.#startPcmStream();
      });

      ws.addEventListener("message", (event) => {
        if (this.ws === ws) this.#handleServerEvent(event.data);
      });

      ws.addEventListener("error", () => {
        if (this.ws !== ws) return;
        this.#showError("Voice WebSocket unavailable (waiting for /api/v1/voice service).");
        this.disable();
      });

      ws.addEventListener("close", () => {
        if (this.ws === ws && this.enabled) this.disable();
      });
    } catch (err) {
      this.pttOnly = false;
      this.#showError(`Could not open voice WebSocket: ${err.message}`);
      this.#stopMic();
    }
  }

  disable() {
    this.enableAttempt += 1;
    this.enabled = false;
    this.pttActive = false;
    this.pttOnly = false;
    this.toggleBtn.textContent = "Enable Voice";
    this.toggleBtn.classList.remove("active");
    this.pttBtn.classList.remove("active");

    this.#stopMic();

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.#setStatus("idle", "Voice Idle");
  }

  async #startPcmStream() {
    if (!this.mediaStream) return;
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return;

    this.audioCtx = new AudioContextCtor();
    if (this.audioCtx.state === "suspended") {
      await this.audioCtx.resume().catch(() => {});
    }
    this.sourceNode = this.audioCtx.createMediaStreamSource(this.mediaStream);

    // Keep audio thread alive if browser throttles minimized/background tabs
    this.visibilityHandler = () => {
      if (this.enabled && this.audioCtx && this.audioCtx.state === "suspended") {
        this.audioCtx.resume().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", this.visibilityHandler);

    if (this.audioCtx.audioWorklet) {
      try {
        await this.audioCtx.audioWorklet.addModule("js/pcm-worklet.js");
        if (!this.enabled || !this.audioCtx) return;
        this.processor = new AudioWorkletNode(this.audioCtx, "pcm-16k-processor");
        this.processor.port.onmessage = (event) => {
          if (!this.enabled || this.isSpeaking || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
          if (this.pttOnly && !this.pttActive) return;
          this.ws.send(event.data);
        };
        this.sourceNode.connect(this.processor);
        this.processor.connect(this.audioCtx.destination);
        return;
      } catch {
        // Fall back to ScriptProcessorNode below if AudioWorklet fails
      }
    }

    this.processor = this.audioCtx.createScriptProcessor(4096, 1, 1);
    this.processor.onaudioprocess = (event) => {
      if (!this.enabled || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      if (this.pttOnly && !this.pttActive) return;
      const input = event.inputBuffer.getChannelData(0);
      const pcmBuffer = downsampleTo16kInt16(input, this.audioCtx.sampleRate);
      this.ws.send(pcmBuffer);
    };

    this.sourceNode.connect(this.processor);
    this.processor.connect(this.audioCtx.destination);
  }

  #stopMic() {
    if (this.visibilityHandler) {
      document.removeEventListener("visibilitychange", this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.processor) {
      this.processor.disconnect();
      if ("port" in this.processor && this.processor.port) {
        this.processor.port.onmessage = null;
      }
      if ("onaudioprocess" in this.processor) {
        this.processor.onaudioprocess = null;
      }
      this.processor = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
  }

  async #startPtt() {
    this.pttActive = true;
    this.pttBtn.classList.add("active");
    if (!this.enabled && !this.pttOnly) {
      await this.enable({ pttOnly: true });
    } else {
      this.#setStatus("listening", "PTT active — speak command");
    }
  }

  #stopPtt() {
    if (!this.pttActive) return;
    this.pttActive = false;
    this.pttBtn.classList.remove("active");
    if (this.pttOnly) {
      this.disable();
    }
  }

  #handleServerEvent(raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    switch (msg.type) {
      case "voice.status":
        this.#setStatus(
          msg.status === "recognizing" ? "processing" : msg.status === "disabled" ? "idle" : "listening",
          `Voice: ${msg.status}`
        );
        break;
      case "voice.wake_detected":
        this.wakeWordEl.textContent = msg.wake_word || this.config.wakeWordPlaceholder;
        this.#setStatus("wake_detected", `Wake word: ${this.wakeWordEl.textContent} (listening for command...)`);
        this.#playWakeChime();
        break;
      case "voice.command_recognized": {
        this.cmdEl.textContent = msg.command_text || msg.command || "Recognized";
        if (msg.response_text) this.spokenEl.textContent = msg.response_text;
        this.#playActionChime();

        if (msg.command === "report") {
          this.#openReportModal();
          break;
        }
        if (msg.command === "close") {
          this.#closeReportModal();
          const drawerClose = document.getElementById("drawer-close-btn");
          if (drawerClose) drawerClose.click();
          break;
        }
        if (msg.command === "minimize") {
          break;
        }
        if (msg.command === "enlarge") {
          this.#closeReportModal();
          const drawerClose = document.getElementById("drawer-close-btn");
          if (drawerClose) drawerClose.click();
          if (document.hidden) {
            window.focus();
          }
          break;
        }

        const targetPanel = COMMAND_TO_PANEL[msg.command];
        if (targetPanel && this.onNavigatePanel) {
          this.onNavigatePanel(targetPanel);
        }
        if (document.hidden) {
          window.focus();
          if ("Notification" in window && Notification.permission === "granted") {
            const n = new Notification(`Ram-Sys — ${(targetPanel || "Status").toUpperCase()}`, {
              body: msg.response_text || `Opened ${targetPanel} panel`
            });
            n.onclick = () => {
              window.focus();
              n.close();
            };
          }
        }
        break;
      }
      case "voice.command_unrecognized":
        this.cmdEl.textContent = msg.command_text || "Unrecognized";
        if (msg.response_text) this.spokenEl.textContent = msg.response_text;
        if (this.enabled) this.#setStatus("listening", "Listening");
        break;
      case "voice.response":
        if (msg.response_text) this.spokenEl.textContent = msg.response_text;
        if (this.enabled) this.#setStatus("listening", "Listening");
        break;
      case "voice.error":
        this.#showError(msg.message || "Voice module error");
        break;
      default:
        break;
    }
  }

  #playWakeChime() {
    const ctx = this.audioCtx;
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const playTone = (freq, startOffset, duration) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.18, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.01);
      };
      // Crisp two-note ding signaling Ram-Sys woke up and is listening
      playTone(880, 0.0, 0.11);
      playTone(1174.66, 0.09, 0.18);
    } catch {
      // Ignore audio chime errors if AudioContext is unavailable
    }
  }

  #playActionChime() {
    const ctx = this.audioCtx;
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const playNote = (freq, startOffset, duration) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.16, now + startOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.01);
      };
      // Distinct confirmation chime when a command action completes
      playNote(587.33, 0.0, 0.09);
      playNote(1318.51, 0.07, 0.16);
    } catch {
      // Ignore audio chime errors if AudioContext is unavailable
    }
  }

  #openReportModal() {
    if (!this.reportModal || !this.reportFrame) return;
    this.reportFrame.src = `report.html?t=${Date.now()}`;
    this.reportModal.classList.remove("hidden");
  }

  #closeReportModal() {
    if (!this.reportModal) return;
    this.reportModal.classList.add("hidden");
    if (this.reportFrame) this.reportFrame.src = "about:blank";
  }

  #speakHumanized(text, fallbackBase64, audioFormat = "audio/wav") {
    // Prefer server-synthesized neural voice (edge-tts audio/mpeg) for consistent humanoid male quality
    if (fallbackBase64) {
      this.#playAudioBase64(fallbackBase64, audioFormat);
      return;
    }
    if (text && "speechSynthesis" in window) {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const isFemale = (v) => /(aria|jenny|zira|hazel|susan|libby|sonia|natasha|female|samantha|victoria|karen|moira)/i.test(v.name);
        const isMale = (v) => /(guy|ryan|george|christopher|eric|steffan|andrew|brian|mark|david|daniel|alex|male)/i.test(v.name);
        const enVoices = voices.filter((v) => /en/i.test(v.lang));
        const preferred =
          enVoices.find((v) => isMale(v) && /(natural|online|google)/i.test(v.name)) ||
          enVoices.find((v) => isMale(v)) ||
          enVoices.find((v) => !isFemale(v)) ||
          enVoices[0] ||
          voices[0];
        this.isSpeaking = true;
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.voice = preferred;
        utter.rate = 1.0;
        utter.pitch = 0.92;
        utter.onend = () => {
          setTimeout(() => { this.isSpeaking = false; }, 350);
          if (this.enabled) this.#setStatus("listening", "Listening");
        };
        utter.onerror = () => {
          this.isSpeaking = false;
          if (this.enabled) this.#setStatus("listening", "Listening");
        };
        window.speechSynthesis.speak(utter);
        return;
      }
    }
    if (this.enabled) {
      this.#setStatus("listening", "Listening");
    }
  }

  #playAudioBase64(base64Audio, mimeType = "audio/mpeg") {
    try {
      this.isSpeaking = true;
      const audio = new Audio(`data:${mimeType};base64,${base64Audio}`);
      const finish = () => {
        setTimeout(() => { this.isSpeaking = false; }, 180);
        if (this.enabled) this.#setStatus("listening", "Listening");
      };
      audio.addEventListener("ended", finish);
      audio.addEventListener("error", finish);
      audio.play().catch(finish);
    } catch {
      this.isSpeaking = false;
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
