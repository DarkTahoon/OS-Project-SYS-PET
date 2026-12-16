import * as THREE from "../vendor/three.module.min.js";

// Evenly spaced along X in a 3D semicircular colonnade behind the central dais
const OBELISK_POSITIONS = [
  { panel: "status", label: "Status", x: -8.1, z: 1.5 },
  { panel: "cpu", label: "CPU", x: -5.8, z: -0.7 },
  { panel: "ram", label: "RAM", x: -3.5, z: -2.4 },
  { panel: "disk", label: "Disk", x: -1.35, z: -3.4 },
  { panel: "network", label: "Network", x: 1.35, z: -3.4 },
  { panel: "temperature", label: "Temp", x: 3.5, z: -2.4 },
  { panel: "brain", label: "Brain", x: 5.8, z: -0.7 },
  { panel: "danger", label: "Danger", x: 8.1, z: 1.5 }
];

function createHieroglyphTextures() {
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = 256;
  colorCanvas.height = 512;
  const cCtx = colorCanvas.getContext("2d");

  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = 256;
  glowCanvas.height = 512;
  const gCtx = glowCanvas.getContext("2d");

  // Natural sunlit sandstone base
  const grad = cCtx.createLinearGradient(0, 0, 256, 512);
  grad.addColorStop(0, "#e3b878");
  grad.addColorStop(0.5, "#d19d5a");
  grad.addColorStop(1, "#b88242");
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, 256, 512);

  // Pure black background for emissive map so only the carved glyphs glow
  gCtx.fillStyle = "#000000";
  gCtx.fillRect(0, 0, 256, 512);

  // Subtle sandstone grain
  for (let i = 0; i < 1600; i += 1) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    cCtx.fillStyle = Math.random() > 0.5 ? "rgba(90,48,16,0.1)" : "rgba(255,244,214,0.14)";
    cCtx.fillRect(x, y, 2, 2);
  }

  // Vertical column border lines
  cCtx.strokeStyle = "rgba(84, 44, 14, 0.55)";
  cCtx.lineWidth = 3;
  cCtx.strokeRect(20, 14, 216, 484);
  cCtx.beginPath();
  cCtx.moveTo(92, 14);
  cCtx.lineTo(92, 498);
  cCtx.moveTo(164, 14);
  cCtx.lineTo(164, 498);
  cCtx.stroke();

  gCtx.strokeStyle = "#555555";
  gCtx.lineWidth = 2;
  gCtx.strokeRect(20, 14, 216, 484);

  const glyphs = ["𓂀", "𓋹", "𓊽", "𓇳", "𓆣", "𓅓", "𓎛", "𓏏", "𓉐", "𓈖", "𓁷", "𓌅"];
  cCtx.fillStyle = "rgba(72, 36, 10, 0.78)";
  cCtx.font = "bold 22px serif";
  cCtx.textAlign = "center";
  cCtx.textBaseline = "middle";

  gCtx.fillStyle = "#ffffff";
  gCtx.font = "bold 22px serif";
  gCtx.textAlign = "center";
  gCtx.textBaseline = "middle";

  for (let row = 0; row < 13; row += 1) {
    const y = 36 + row * 36;
    for (let col = 0; col < 3; col += 1) {
      const x = 56 + col * 72;
      const g = glyphs[(row * 3 + col * 5) % glyphs.length];
      cCtx.fillText(g, x, y);
      gCtx.fillText(g, x, y);
    }
    cCtx.beginPath();
    cCtx.strokeStyle = "rgba(84, 44, 14, 0.35)";
    cCtx.lineWidth = 1.5;
    cCtx.moveTo(24, y + 18);
    cCtx.lineTo(232, y + 18);
    cCtx.stroke();
  }

  const colorTex = new THREE.CanvasTexture(colorCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  const emissiveTex = new THREE.CanvasTexture(glowCanvas);
  return { colorTex, emissiveTex };
}

/**
 * Renders a luminous daytime 3D Egyptian Desert Sanctuary with 8 chiseled
 * obelisks whose carved hieroglyph inscriptions glow gold with live metrics.
 */
export class Temple3DScene {
  constructor({ canvas, labelsContainer, pyramidWrap, onSelectPanel }) {
    this.canvas = canvas;
    this.labelsContainer = labelsContainer;
    this.pyramidWrap = pyramidWrap;
    this.onSelectPanel = onSelectPanel;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xe6c79c, 0.014);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 140);
    this.baseCam = new THREE.Vector3(0, 4.35, 13.8);
    this.camera.position.copy(this.baseCam);
    this.camera.lookAt(0, 1.45, 0);

    this.mouseNdc = new THREE.Vector2(0, 0);
    this.raycaster = new THREE.Raycaster();
    this.hoveredPanel = null;
    this.activePanel = null;
    this.obelisks = new Map();
    this.hitMeshes = [];
    this.clock = new THREE.Clock();
    this.daisAnchor = new THREE.Vector3(0, 0.46, 0);

    const { colorTex, emissiveTex } = createHieroglyphTextures();
    this.hieroglyphTex = colorTex;
    this.hieroglyphEmissiveTex = emissiveTex;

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
    // Classic daytime Egyptian illustration lighting: azure sky bounce + warm sand bounce
    const hemi = new THREE.HemisphereLight(0x9be2ff, 0xd49b5a, 1.15);
    this.scene.add(hemi);

    // Warm crisp desert sun casting diagonal shadows
    const sun = new THREE.DirectionalLight(0xfff1cf, 2.5);
    sun.position.set(13, 18, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 48;
    sun.shadow.camera.left = -15;
    sun.shadow.camera.right = 15;
    sun.shadow.camera.top = 15;
    sun.shadow.camera.bottom = -15;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    // Soft front fill so all carved inscriptions read cleanly
    const fill = new THREE.DirectionalLight(0xfff6e5, 0.85);
    fill.position.set(-10, 8, 12);
    this.scene.add(fill);
  }

  #setupDesertTerrain() {
    // Warm golden horizon haze so distant dunes blend into the painted sky
    this.scene.fog = new THREE.FogExp2(0xecd0a2, 0.0115);

    // Procedural wind-rippled Sahara sand texture
    const sandCanvas = document.createElement("canvas");
    sandCanvas.width = 512;
    sandCanvas.height = 512;
    const sctx = sandCanvas.getContext("2d");
    sctx.fillStyle = "#dba968";
    sctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 6) {
      const wave = Math.sin(y * 0.11) * 8;
      sctx.strokeStyle = y % 12 === 0 ? "rgba(255, 232, 184, 0.18)" : "rgba(148, 92, 38, 0.14)";
      sctx.lineWidth = 2;
      sctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const py = y + Math.sin((x + wave) * 0.05) * 2.5;
        if (x === 0) sctx.moveTo(x, py);
        else sctx.lineTo(x, py);
      }
      sctx.stroke();
    }
    for (let i = 0; i < 2400; i += 1) {
      const gx = (i * 73) % 512;
      const gy = (i * 137) % 512;
      sctx.fillStyle = i % 2 === 0 ? "rgba(255, 238, 198, 0.14)" : "rgba(116, 68, 24, 0.12)";
      sctx.fillRect(gx, gy, 2, 2);
    }
    const sandTex = new THREE.CanvasTexture(sandCanvas);
    sandTex.wrapS = THREE.RepeatWrapping;
    sandTex.wrapT = THREE.RepeatWrapping;
    sandTex.repeat.set(14, 14);
    sandTex.colorSpace = THREE.SRGBColorSpace;

    const geo = new THREE.PlaneGeometry(140, 140, 96, 96);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);
      const outerWeight = Math.max(0, Math.min(1, (dist - 9.2) / 14));
      const ridge1 = Math.sin(x * 0.11 + Math.sin(z * 0.08) * 1.4) * 1.65;
      const ridge2 = Math.cos(z * 0.09 - x * 0.05) * 1.25;
      const farRise = Math.max(0, (-z - 18) * 0.12);
      const dune = (ridge1 + ridge2 + farRise) * outerWeight;
      pos.setY(i, dune);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: sandTex,
      color: 0xe2b172,
      roughness: 0.94,
      metalness: 0.02
    });
    const ground = new THREE.Mesh(geo, mat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Sunlit sandstone temple plaza ring connecting the 8 obelisks
    const ringGeo = new THREE.RingGeometry(4.6, 8.8, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xc48b4d,
      roughness: 0.86,
      metalness: 0.05
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.02;
    ring.receiveShadow = true;
    this.scene.add(ring);
  }

  #setupCentralDais() {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xb87e3c,
      roughness: 0.78,
      metalness: 0.08,
      flatShading: true
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xf5c542,
      emissive: 0x5c3e08,
      roughness: 0.3,
      metalness: 0.75
    });

    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.2, 0.24, 4), stoneMat);
    step1.rotation.y = Math.PI / 4;
    step1.position.y = 0.12;
    step1.receiveShadow = true;
    step1.castShadow = true;
    this.scene.add(step1);

    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.5, 0.22, 4), stoneMat);
    step2.rotation.y = Math.PI / 4;
    step2.position.y = 0.35;
    step2.receiveShadow = true;
    step2.castShadow = true;
    this.scene.add(step2);

    const trim = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.75, 48), goldTrimMat);
    trim.rotation.x = -Math.PI / 2;
    trim.position.y = 0.03;
    this.scene.add(trim);

    // Invisible 3D pyramid proxy that casts a real directional shadow onto the dais & plaza
    const shadowProxy = new THREE.Mesh(
      new THREE.ConeGeometry(1.45, 2.3, 4),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    shadowProxy.rotation.y = Math.PI / 4;
    shadowProxy.position.y = 1.61;
    shadowProxy.castShadow = true;
    this.scene.add(shadowProxy);
  }

  #setupObeliskRing() {
    for (const def of OBELISK_POSITIONS) {
      const group = new THREE.Group();
      group.position.set(def.x, 0, def.z);
      group.lookAt(0, 0, 0);

      // Tapered sandstone plinth base
      const baseMat = new THREE.MeshStandardMaterial({
        map: this.hieroglyphTex,
        color: 0xd9a76a,
        roughness: 0.8,
        metalness: 0.06,
        flatShading: true
      });
      const baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.94, 0.8, 4), baseMat);
      baseMesh.rotation.y = Math.PI / 4;
      baseMesh.position.y = 0.4;
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      baseMesh.userData.panel = def.panel;
      group.add(baseMesh);

      // Chiseled 4-sided shaft where ONLY the carved hieroglyph inscriptions glow
      const fillUniform = { value: 0.08 };
      const shaftMat = new THREE.MeshStandardMaterial({
        map: this.hieroglyphTex,
        emissive: new THREE.Color(0xffca3a),
        emissiveMap: this.hieroglyphEmissiveTex,
        emissiveIntensity: 2.6,
        roughness: 0.7,
        metalness: 0.08,
        flatShading: true
      });

      shaftMat.onBeforeCompile = (shader) => {
        shader.uniforms.uFillHeight = fillUniform;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying float vGlyphY;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlyphY = uv.y;");
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            "#include <common>\nuniform float uFillHeight;\nvarying float vGlyphY;"
          )
          .replace(
            "#include <emissivemap_fragment>",
            "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= smoothstep(uFillHeight + 0.04, uFillHeight - 0.04, vGlyphY);"
          );
      };

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.54, 3.65, 4), shaftMat);
      shaft.rotation.y = Math.PI / 4;
      shaft.position.y = 2.625;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      shaft.userData.panel = def.panel;
      group.add(shaft);

      // Flush 4-sided Golden Pyramidion tip
      const tipMat = new THREE.MeshStandardMaterial({
        color: 0xffdf70,
        emissive: 0xb87b14,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.8,
        flatShading: true
      });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.56, 4), tipMat);
      tip.rotation.y = Math.PI / 4;
      tip.position.y = 4.73;
      tip.castShadow = true;
      tip.userData.panel = def.panel;
      group.add(tip);

      this.scene.add(group);
      this.hitMeshes.push(baseMesh, shaft, tip);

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
        shaftMat,
        fillUniform,
        tipMat,
        plaque,
        targetFill: 0.08,
        isAlert: false,
        anchor: new THREE.Vector3(def.x, 5.25, def.z)
      });
    }
  }

  #setupDustMotes() {
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = 0.5 + Math.random() * 5.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff3c4,
      size: 0.055,
      transparent: true,
      opacity: 0.45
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
      ob.targetFill = Math.max(0.05, Math.min(1, Number(fillPct) / 100));
    }
    ob.isAlert = Boolean(isAlert);
    ob.plaque.classList.toggle("has-alert", ob.isAlert);
  }

  #animate() {
    const t = this.clock.getElapsedTime();

    const targetCamX = this.mouseNdc.x * 0.55;
    const targetCamY = this.baseCam.y + this.mouseNdc.y * 0.25;
    this.camera.position.x += (targetCamX - this.camera.position.x) * 0.05;
    this.camera.position.y += (targetCamY - this.camera.position.y) * 0.05;
    this.camera.lookAt(0, 1.45, 0);

    if (this.dust) {
      this.dust.rotation.y = t * 0.02;
    }

    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const proj = new THREE.Vector3();

    // Lock the HTML/CSS 3D Pyramid directly onto the center of the 3D stone dais
    if (this.pyramidWrap && w > 0 && h > 0) {
      proj.copy(this.daisAnchor).project(this.camera);
      const px = (proj.x * 0.5 + 0.5) * w;
      const py = (-proj.y * 0.5 + 0.5) * h;
      this.pyramidWrap.style.left = `${px.toFixed(1)}px`;
      this.pyramidWrap.style.top = `${py.toFixed(1)}px`;
    }

    for (const [panel, ob] of this.obelisks.entries()) {
      ob.fillUniform.value += (ob.targetFill - ob.fillUniform.value) * 0.08;

      const highlighted = panel === this.hoveredPanel || panel === this.activePanel;
      const targetY = highlighted ? 0.16 : 0.0;
      ob.group.position.y += (targetY - ob.group.position.y) * 0.12;

      if (ob.isAlert) {
        ob.shaftMat.emissive.setHex(0xff3b3b);
        ob.shaftMat.emissiveIntensity = 2.8 + Math.sin(t * 6) * 0.6;
        ob.tipMat.emissive.setHex(0xdc2626);
        ob.tipMat.emissiveIntensity = 0.8 + Math.sin(t * 6) * 0.35;
      } else {
        ob.shaftMat.emissive.setHex(0xffca3a);
        ob.shaftMat.emissiveIntensity = highlighted ? 3.2 : 2.4;
        ob.tipMat.emissive.setHex(highlighted ? 0xf5c542 : 0xb87b14);
        ob.tipMat.emissiveIntensity = highlighted ? 1.15 : 0.45;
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
