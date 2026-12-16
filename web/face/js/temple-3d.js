import * as THREE from "../vendor/three.module.min.js";

const OBELISK_DEFS = [
  { panel: "status", label: "Status", angleDeg: -124 },
  { panel: "cpu", label: "CPU", angleDeg: -90 },
  { panel: "ram", label: "RAM", angleDeg: -56 },
  { panel: "disk", label: "Disk", angleDeg: -22 },
  { panel: "network", label: "Network", angleDeg: 22 },
  { panel: "temperature", label: "Temp", angleDeg: 56 },
  { panel: "brain", label: "Brain", angleDeg: 90 },
  { panel: "danger", label: "Danger", angleDeg: 124 }
];

/**
 * Renders the 3D Egyptian Desert Temple with 8 sculpted 3D Obelisks
 * arranged in a circular colonnade around the central Pyramid of Horus.
 */
export class Temple3DScene {
  constructor({ canvas, labelsContainer, onSelectPanel }) {
    this.canvas = canvas;
    this.labelsContainer = labelsContainer;
    this.onSelectPanel = onSelectPanel;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x1b1626, 0.022);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 140);
    this.baseCam = new THREE.Vector3(0, 4.7, 15.8);
    this.camera.position.copy(this.baseCam);
    this.camera.lookAt(0, 1.35, 0);

    this.mouseNdc = new THREE.Vector2(0, 0);
    this.raycaster = new THREE.Raycaster();
    this.hoveredPanel = null;
    this.activePanel = null;
    this.obelisks = new Map();
    this.hitMeshes = [];
    this.clock = new THREE.Clock();

    this.#setupLights();
    this.#setupDesertTerrain();
    this.#setupCentralDais();
    this.#setupObeliskRing();
    this.#setupDustMotes();
    this.#bindEvents();
    this.#resize();
    this.#animate();
  }

  #setupLights() {
    const hemi = new THREE.HemisphereLight(0xffd29d, 0x3b2216, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffb86c, 2.3);
    sun.position.set(14, 16, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 48;
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 14;
    sun.shadow.camera.bottom = -14;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x60a5fa, 0.55);
    rim.position.set(-12, 8, -10);
    this.scene.add(rim);

    // Golden aura light radiating from the central Pyramid throne
    this.centerLight = new THREE.PointLight(0xf5c542, 2.2, 18, 1.5);
    this.centerLight.position.set(0, 2.2, 0);
    this.scene.add(this.centerLight);
  }

  #setupDesertTerrain() {
    const geo = new THREE.PlaneGeometry(96, 96, 56, 56);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);
      // Keep the inner temple circle flat so obelisks sit cleanly on the sand
      const outerWeight = Math.max(0, Math.min(1, (dist - 8.5) / 10));
      const dune =
        (Math.sin(x * 0.16 + z * 0.08) * 1.15 +
          Math.cos(z * 0.14 - x * 0.05) * 0.95) *
        outerWeight;
      pos.setY(i, dune);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: 0x9e6a35,
      roughness: 0.92,
      metalness: 0.04
    });
    const ground = new THREE.Mesh(geo, mat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Subtle circular temple floor ring connecting all 8 obelisks around the Pyramid
    const ringGeo = new THREE.RingGeometry(5.6, 8.2, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x6e4720,
      roughness: 0.85,
      metalness: 0.08
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.02;
    ring.receiveShadow = true;
    this.scene.add(ring);
  }

  #setupCentralDais() {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x805524,
      roughness: 0.78,
      metalness: 0.12
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd49b1a,
      emissive: 0x3b2604,
      roughness: 0.35,
      metalness: 0.7
    });

    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.55, 0.28, 4), stoneMat);
    step1.rotation.y = Math.PI / 4;
    step1.position.y = 0.14;
    step1.receiveShadow = true;
    step1.castShadow = true;
    this.scene.add(step1);

    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.8, 0.26, 4), stoneMat);
    step2.rotation.y = Math.PI / 4;
    step2.position.y = 0.41;
    step2.receiveShadow = true;
    step2.castShadow = true;
    this.scene.add(step2);

    const trim = new THREE.Mesh(new THREE.RingGeometry(2.9, 3.05, 48), goldTrimMat);
    trim.rotation.x = -Math.PI / 2;
    trim.position.y = 0.04;
    this.scene.add(trim);
  }

  #setupObeliskRing() {
    const radiusX = 7.1;
    const radiusZ = 5.3;

    const stoneBaseMat = new THREE.MeshStandardMaterial({
      color: 0x6b4518,
      roughness: 0.8,
      metalness: 0.15
    });

    for (const def of OBELISK_DEFS) {
      const rad = (def.angleDeg * Math.PI) / 180;
      const x = Math.sin(rad) * radiusX;
      const z = -Math.cos(rad) * radiusZ;

      const group = new THREE.Group();
      group.position.set(x, 0, z);
      // Face each obelisk slightly inward toward the central Pyramid boss
      group.lookAt(0, 0, 0);

      // Two-stepped stone plinth
      const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.28, 1.35), stoneBaseMat);
      plinth1.position.y = 0.14;
      plinth1.castShadow = true;
      plinth1.receiveShadow = true;
      group.add(plinth1);

      const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.24, 1.05), stoneBaseMat);
      plinth2.position.y = 0.4;
      plinth2.castShadow = true;
      plinth2.receiveShadow = true;
      group.add(plinth2);

      // Main 4-sided tapered sandstone shaft
      const shaftMat = new THREE.MeshStandardMaterial({
        color: 0xc9943b,
        roughness: 0.65,
        metalness: 0.18
      });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 3.85, 4), shaftMat);
      shaft.rotation.y = Math.PI / 4;
      shaft.position.y = 2.44;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      shaft.userData.panel = def.panel;
      group.add(shaft);

      // Inner glowing progress sheath (rises from base as metric % increases)
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0xffe57f,
        emissive: 0xf5c542,
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.5,
        transparent: true,
        opacity: 0.72
      });
      const glowGeo = new THREE.CylinderGeometry(0.305, 0.495, 3.82, 4);
      glowGeo.translate(0, 1.91, 0); // Pivot at bottom so scale.y grows upward
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      glowMesh.rotation.y = Math.PI / 4;
      glowMesh.position.y = 0.52;
      glowMesh.scale.y = 0.05;
      glowMesh.userData.panel = def.panel;
      group.add(glowMesh);

      // Golden Pyramidion tip
      const tipMat = new THREE.MeshStandardMaterial({
        color: 0xffe57f,
        emissive: 0x8f620a,
        emissiveIntensity: 0.6,
        roughness: 0.22,
        metalness: 0.85
      });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.395, 0.62, 4), tipMat);
      tip.rotation.y = Math.PI / 4;
      tip.position.y = 4.67;
      tip.castShadow = true;
      tip.userData.panel = def.panel;
      group.add(tip);

      this.scene.add(group);
      this.hitMeshes.push(shaft, glowMesh, tip);

      // Projected HTML nameplate above the 3D obelisk tip
      const plaque = document.createElement("button");
      plaque.type = "button";
      plaque.className = "obelisk-plaque tab-btn";
      plaque.dataset.panel = def.panel;
      plaque.innerHTML = `<span class="obelisk-name">${def.label}</span><span class="obelisk-stat" id="ob-stat-${def.panel}">--</span>`;
      plaque.addEventListener("click", () => {
        if (this.onSelectPanel) this.onSelectPanel(def.panel);
      });
      plaque.addEventListener("pointerenter", () => {
        this.hoveredPanel = def.panel;
      });
      plaque.addEventListener("pointerleave", () => {
        if (this.hoveredPanel === def.panel) this.hoveredPanel = null;
      });
      this.labelsContainer.appendChild(plaque);

      this.obelisks.set(def.panel, {
        def,
        group,
        tip,
        tipMat,
        glowMesh,
        glowMat,
        plaque,
        targetFill: 0.08,
        isAlert: false,
        anchor: new THREE.Vector3(x, 5.25, z)
      });
    }
  }

  #setupDustMotes() {
    const count = 130;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 26;
      positions[i * 3 + 1] = 0.4 + Math.random() * 6.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.07,
      transparent: true,
      opacity: 0.55
    });
    this.dust = new THREE.Points(geo, mat);
    this.scene.add(this.dust);
  }

  #bindEvents() {
    window.addEventListener("resize", () => this.#resize());

    window.addEventListener("pointermove", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.mouseNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
      const hitPanel = hits.length > 0 ? hits[0].object.userData.panel : null;
      this.canvas.style.cursor = hitPanel ? "pointer" : "default";
      if (hitPanel) {
        this.hoveredPanel = hitPanel;
      } else if (!this.labelsContainer.querySelector(".obelisk-plaque:hover")) {
        this.hoveredPanel = null;
      }
    });

    this.canvas.addEventListener("click", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
      if (hits.length > 0 && hits[0].object.userData.panel && this.onSelectPanel) {
        this.onSelectPanel(hits[0].object.userData.panel);
      }
    });
  }

  #resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setActivePanel(panelName) {
    this.activePanel = panelName;
    for (const [panel, ob] of this.obelisks.entries()) {
      ob.plaque.classList.toggle("active", panel === panelName);
    }
  }

  setObeliskState(panel, { statText, fillPct, isAlert = false }) {
    const ob = this.obelisks.get(panel);
    if (!ob) return;
    const statEl = ob.plaque.querySelector(".obelisk-stat");
    if (statEl && statText !== undefined) statEl.textContent = statText;
    if (fillPct !== undefined) {
      ob.targetFill = Math.max(0.04, Math.min(1, Number(fillPct) / 100));
    }
    ob.isAlert = Boolean(isAlert);
    ob.plaque.classList.toggle("has-alert", ob.isAlert);
  }

  #animate() {
    const t = this.clock.getElapsedTime();

    // Gentle 3D camera parallax so the circular ring depth feels alive
    const targetCamX = this.mouseNdc.x * 0.75;
    const targetCamY = this.baseCam.y + this.mouseNdc.y * 0.35;
    this.camera.position.x += (targetCamX - this.camera.position.x) * 0.05;
    this.camera.position.y += (targetCamY - this.camera.position.y) * 0.05;
    this.camera.lookAt(0, 1.35, 0);

    if (this.dust) {
      this.dust.rotation.y = t * 0.025;
    }

    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const proj = new THREE.Vector3();

    for (const [panel, ob] of this.obelisks.entries()) {
      // Smoothly animate golden progress fill height
      ob.glowMesh.scale.y += (ob.targetFill - ob.glowMesh.scale.y) * 0.08;

      const highlighted = panel === this.hoveredPanel || panel === this.activePanel;
      const targetY = highlighted ? 0.18 : 0.0;
      ob.group.position.y += (targetY - ob.group.position.y) * 0.12;

      if (ob.isAlert) {
        ob.glowMat.color.setHex(0xf87171);
        ob.glowMat.emissive.setHex(0xef4444);
        ob.tipMat.emissive.setHex(0xdc2626);
        ob.tipMat.emissiveIntensity = 0.8 + Math.sin(t * 6) * 0.35;
      } else {
        ob.glowMat.color.setHex(0xffe57f);
        ob.glowMat.emissive.setHex(0xf5c542);
        ob.tipMat.emissive.setHex(highlighted ? 0xf5c542 : 0x8f620a);
        ob.tipMat.emissiveIntensity = highlighted ? 1.15 : 0.55;
      }

      // Project 3D obelisk tip onto 2D screen space for crisp floating nameplates
      if (w > 0 && h > 0) {
        proj.copy(ob.anchor);
        proj.y += ob.group.position.y;
        proj.project(this.camera);
        const sx = (proj.x * 0.5 + 0.5) * w;
        const sy = (-proj.y * 0.5 + 0.5) * h;
        ob.plaque.style.left = `${sx.toFixed(1)}px`;
        ob.plaque.style.top = `${sy.toFixed(1)}px`;
      }
    }

    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(() => this.#animate());
  }
}
