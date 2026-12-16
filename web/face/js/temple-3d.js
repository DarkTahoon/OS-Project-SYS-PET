import * as THREE from "../vendor/three.module.min.js";

const OBELISK_DEFS = [
  { panel: "status", label: "Status", angleDeg: -116 },
  { panel: "cpu", label: "CPU", angleDeg: -82 },
  { panel: "ram", label: "RAM", angleDeg: -48 },
  { panel: "disk", label: "Disk", angleDeg: -17 },
  { panel: "network", label: "Network", angleDeg: 17 },
  { panel: "temperature", label: "Temp", angleDeg: 48 },
  { panel: "brain", label: "Brain", angleDeg: 82 },
  { panel: "danger", label: "Danger", angleDeg: 116 }
];

function createHieroglyphTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  // Warm carved sandstone base
  const grad = ctx.createLinearGradient(0, 0, 256, 512);
  grad.addColorStop(0, "#d49a56");
  grad.addColorStop(0.5, "#c28340");
  grad.addColorStop(1, "#a66b2e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle stone grain
  for (let i = 0; i < 1400; i += 1) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? "rgba(60,30,10,0.12)" : "rgba(255,230,180,0.1)";
    ctx.fillRect(x, y, 2, 2);
  }

  // Carved vertical column borders
  ctx.strokeStyle = "rgba(58, 28, 8, 0.55)";
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 12, 220, 488);
  ctx.beginPath();
  ctx.moveTo(92, 12);
  ctx.lineTo(92, 500);
  ctx.moveTo(164, 12);
  ctx.lineTo(164, 500);
  ctx.stroke();

  // Carved Egyptian glyphs along the 3 columns
  const glyphs = ["𓂀", "𓋹", "𓊽", "𓇳", "𓆣", "𓅓", "𓎛", "𓏏", "𓉐", "𓈖", "𓁷", "𓌅"];
  ctx.fillStyle = "rgba(48, 22, 6, 0.72)";
  ctx.font = "bold 22px serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let row = 0; row < 13; row += 1) {
    const y = 34 + row * 36;
    for (let col = 0; col < 3; col += 1) {
      const x = 55 + col * 73;
      const g = glyphs[(row * 3 + col * 5) % glyphs.length];
      ctx.fillText(g, x, y);
    }
    ctx.beginPath();
    ctx.strokeStyle = "rgba(58, 28, 8, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.moveTo(22, y + 18);
    ctx.lineTo(234, y + 18);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Renders the 3D Egyptian Desert Temple with 8 chiseled 3D Obelisks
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
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x1f1829, 0.018);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 140);
    // Zoomed closer so both the central Pyramid and the 8 obelisks read clearly
    this.baseCam = new THREE.Vector3(0, 4.15, 13.3);
    this.camera.position.copy(this.baseCam);
    this.camera.lookAt(0, 1.55, 0);

    this.mouseNdc = new THREE.Vector2(0, 0);
    this.raycaster = new THREE.Raycaster();
    this.hoveredPanel = null;
    this.activePanel = null;
    this.obelisks = new Map();
    this.hitMeshes = [];
    this.clock = new THREE.Clock();
    this.hieroglyphTex = createHieroglyphTexture();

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
    // Warm balanced sky & sand ambient fill so carved glyphs stay crisp
    const hemi = new THREE.HemisphereLight(0xffe0b2, 0x5c3720, 1.15);
    this.scene.add(hemi);

    // Front-right golden sunset key light
    const sun = new THREE.DirectionalLight(0xffcb85, 2.0);
    sun.position.set(11, 15, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 45;
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 14;
    sun.shadow.camera.bottom = -14;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    // Soft front-left fill light so left obelisks aren't overly dark
    const fill = new THREE.DirectionalLight(0xffd7a8, 0.75);
    fill.position.set(-10, 7, 10);
    this.scene.add(fill);

    this.centerLight = new THREE.PointLight(0xf5c542, 2.4, 20, 1.4);
    this.centerLight.position.set(0, 2.5, 0.8);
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
      const outerWeight = Math.max(0, Math.min(1, (dist - 8.5) / 10));
      const dune =
        (Math.sin(x * 0.16 + z * 0.08) * 1.1 +
          Math.cos(z * 0.14 - x * 0.05) * 0.9) *
        outerWeight;
      pos.setY(i, dune);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xa66f38,
      roughness: 0.92,
      metalness: 0.03
    });
    const ground = new THREE.Mesh(geo, mat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    const ringGeo = new THREE.RingGeometry(5.2, 8.6, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x734a22,
      roughness: 0.86,
      metalness: 0.06
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.02;
    ring.receiveShadow = true;
    this.scene.add(ring);
  }

  #setupCentralDais() {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x8a5c28,
      roughness: 0.78,
      metalness: 0.1,
      flatShading: true
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe5b53a,
      emissive: 0x4d3206,
      roughness: 0.35,
      metalness: 0.7
    });

    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.25, 0.24, 4), stoneMat);
    step1.rotation.y = Math.PI / 4;
    step1.position.y = 0.12;
    step1.receiveShadow = true;
    step1.castShadow = true;
    this.scene.add(step1);

    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.55, 0.22, 4), stoneMat);
    step2.rotation.y = Math.PI / 4;
    step2.position.y = 0.35;
    step2.receiveShadow = true;
    step2.castShadow = true;
    this.scene.add(step2);

    const trim = new THREE.Mesh(new THREE.RingGeometry(2.65, 2.8, 48), goldTrimMat);
    trim.rotation.x = -Math.PI / 2;
    trim.position.y = 0.04;
    this.scene.add(trim);
  }

  #setupObeliskRing() {
    const radiusX = 7.4;
    const radiusZ = 4.6;

    for (const def of OBELISK_DEFS) {
      const rad = (def.angleDeg * Math.PI) / 180;
      const x = Math.sin(rad) * radiusX;
      const z = -Math.cos(rad) * radiusZ;

      const group = new THREE.Group();
      group.position.set(x, 0, z);
      group.lookAt(0, 0, 0);

      // Tapered sandstone plinth base (matching reference obelisk)
      const baseMat = new THREE.MeshStandardMaterial({
        map: this.hieroglyphTex,
        color: 0xc28a48,
        roughness: 0.78,
        metalness: 0.08,
        flatShading: true
      });
      const baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.74, 0.82, 4), baseMat);
      baseMesh.rotation.y = Math.PI / 4;
      baseMesh.position.y = 0.41;
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      baseMesh.userData.panel = def.panel;
      group.add(baseMesh);

      // Chiseled 4-sided tapered obelisk shaft with carved hieroglyphics
      const shaftMat = new THREE.MeshStandardMaterial({
        map: this.hieroglyphTex,
        color: 0xd9a15b,
        roughness: 0.68,
        metalness: 0.1,
        flatShading: true
      });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 3.65, 4), shaftMat);
      shaft.rotation.y = Math.PI / 4;
      shaft.position.y = 2.645;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      shaft.userData.panel = def.panel;
      group.add(shaft);

      // Flush golden energy progress sheath rising up the 4 flat sides
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0xffe57f,
        emissive: 0xf5c542,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.45,
        transparent: true,
        opacity: 0.62,
        flatShading: true
      });
      const glowGeo = new THREE.CylinderGeometry(0.252, 0.432, 3.64, 4);
      glowGeo.translate(0, 1.82, 0);
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      glowMesh.rotation.y = Math.PI / 4;
      glowMesh.position.y = 0.82;
      glowMesh.scale.y = 0.05;
      glowMesh.userData.panel = def.panel;
      group.add(glowMesh);

      // Flush 4-sided Pyramidion tip (exact 0.24 radius matching shaft top — no rocket overhang!)
      const tipMat = new THREE.MeshStandardMaterial({
        color: 0xffe074,
        emissive: 0x99660c,
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.75,
        flatShading: true
      });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.58, 4), tipMat);
      tip.rotation.y = Math.PI / 4;
      tip.position.y = 4.76;
      tip.castShadow = true;
      tip.userData.panel = def.panel;
      group.add(tip);

      this.scene.add(group);
      this.hitMeshes.push(baseMesh, shaft, glowMesh, tip);

      // Projected HTML nameplate above each 3D obelisk tip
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
        anchor: new THREE.Vector3(x, 5.3, z)
      });
    }
  }

  #setupDustMotes() {
    const count = 130;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = 0.4 + Math.random() * 6.0;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 16;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.065,
      transparent: true,
      opacity: 0.52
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

    const targetCamX = this.mouseNdc.x * 0.65;
    const targetCamY = this.baseCam.y + this.mouseNdc.y * 0.3;
    this.camera.position.x += (targetCamX - this.camera.position.x) * 0.05;
    this.camera.position.y += (targetCamY - this.camera.position.y) * 0.05;
    this.camera.lookAt(0, 1.55, 0);

    if (this.dust) {
      this.dust.rotation.y = t * 0.025;
    }

    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const proj = new THREE.Vector3();

    for (const [panel, ob] of this.obelisks.entries()) {
      ob.glowMesh.scale.y += (ob.targetFill - ob.glowMesh.scale.y) * 0.08;

      const highlighted = panel === this.hoveredPanel || panel === this.activePanel;
      const targetY = highlighted ? 0.16 : 0.0;
      ob.group.position.y += (targetY - ob.group.position.y) * 0.12;

      if (ob.isAlert) {
        ob.glowMat.color.setHex(0xf87171);
        ob.glowMat.emissive.setHex(0xef4444);
        ob.tipMat.emissive.setHex(0xdc2626);
        ob.tipMat.emissiveIntensity = 0.8 + Math.sin(t * 6) * 0.35;
      } else {
        ob.glowMat.color.setHex(0xffe57f);
        ob.glowMat.emissive.setHex(0xf5c542);
        ob.tipMat.emissive.setHex(highlighted ? 0xf5c542 : 0x99660c);
        ob.tipMat.emissiveIntensity = highlighted ? 1.15 : 0.55;
      }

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
