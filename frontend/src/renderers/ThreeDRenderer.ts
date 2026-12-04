import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  AgentStateName,
  SimulationStateSnapshot,
  VenueDetailResponse,
} from '../types/api';
import { toThreeWorldPosition } from './coordinates';
import { AgentInterpolator } from './interpolator';
import { normalizeSimulationState } from './normalizer';
import type {
  CameraCommand,
  ISimulationRenderer,
  NormalizedSimulationState,
  NormalizedZone,
  RenderOptions,
  RenderPerformanceStats,
  RendererCapabilities,
} from './types';

const MAX_AGENTS = 2500;
const MAX_HEATMAP_CELLS = 140;

const CLOTHING_PALETTE = [
  0x5f7d99,
  0x6b8299,
  0x5a857e,
  0x6e738c,
  0x7a766d,
  0x5b6a78,
];

const SKIN_TONES = [0xd8b48a, 0xc79b6b, 0xb07c4f, 0x8a5b36, 0xe4c5a0];

function getStateShirtColor(agentId: number, state: AgentStateName): number {
  switch (state) {
    case 'EVACUATING':
      return 0xcf524e;
    case 'QUEUED':
      return 0xc79a3b;
    case 'WAITING':
      return 0xd0773b;
    case 'SERVICING':
      return 0x4ea86d;
    case 'ARRIVING':
      return 0x5c9cad;
    default:
      return CLOTHING_PALETTE[Math.abs(agentId) % CLOTHING_PALETTE.length];
  }
}

function getZonePadColor(zoneType: string, status: string): number {
  if (status === 'CLOSED') return 0x2c3038;
  if (status === 'OVERLOADED') return 0x5e2828;
  if (status === 'CONGESTED') return 0x57431f;
  switch (zoneType) {
    case 'ENTRANCE':
      return 0x23382c;
    case 'EXIT':
    case 'EMERGENCY_EXIT':
      return 0x21353b;
    case 'FOOD_STALL':
    case 'TICKET_COUNTER':
    case 'EXHIBITION_BOOTH':
      return 0x2f2b22;
    case 'SECURITY_CHECK':
      return 0x242c38;
    case 'MEDICAL':
      return 0x3b2427;
    case 'STAGE':
    case 'ARENA':
    case 'RELIGIOUS_CONGREGATION':
      return 0x252a33;
    case 'GENERAL':
      return 0x222d26;
    default:
      return 0x22252c;
  }
}

/**
 * 3D Low-Poly Human Simulation Renderer built with Three.js:
 * - GPU-instanced low-poly articulated humanoids driven by authoritative C++ snapshots
 * - Clean architectural venues (stage, food stalls, medical tent, entrances, exits, turf)
 * - Reusable instanced heatmap tiles (zero per-tick buffer allocations)
 * - Adaptive shadow & LOD scaling optimized for integrated Intel GPUs
 */
export class ThreeDRenderer implements ISimulationRenderer {
  private labelsLayer: HTMLDivElement | null = null;
  private topology: VenueDetailResponse | null = null;
  private lastSnapshot: SimulationStateSnapshot | null = null;
  private normalizedState: NormalizedSimulationState | null = null;
  private readonly interpolator = new AgentInterpolator(260, {
    adaptiveCadence: true,
    trackTrails: false,
  });

  private options: RenderOptions = {
    showLabels: true,
    showPathways: true,
    showAgentIds: false,
    showHeatmap: false,
  };

  private width = 800;
  private height = 500;
  private currentDpr = 1;
  private shadowsActive = true;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private webglUnavailableReason: string | null = null;

  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private controls: OrbitControls | null = null;
  private sunLight: THREE.DirectionalLight | null = null;

  private staticVenueGroup: THREE.Group | null = null;
  private pathwayGroup: THREE.Group | null = null;
  private zoneGroup: THREE.Group | null = null;
  private crowdGroup: THREE.Group | null = null;
  private heatmapMesh: THREE.InstancedMesh | null = null;

  private readonly zonePadMaterials = new Map<number, { mat: THREE.MeshLambertMaterial; zoneType: string }>();
  private readonly zoneHitMeshes: Array<{ mesh: THREE.Mesh; zoneId: number }> = [];

  private headMesh: THREE.InstancedMesh | null = null;
  private torsoMesh: THREE.InstancedMesh | null = null;
  private leftArmMesh: THREE.InstancedMesh | null = null;
  private rightArmMesh: THREE.InstancedMesh | null = null;
  private leftLegMesh: THREE.InstancedMesh | null = null;
  private rightLegMesh: THREE.InstancedMesh | null = null;

  private readonly geometriesToDispose: THREE.BufferGeometry[] = [];
  private readonly materialsToDispose: THREE.Material[] = [];
  private readonly venueGeometries: THREE.BufferGeometry[] = [];
  private readonly venueMaterials: THREE.Material[] = [];
  private readonly labelElements = new Map<number, HTMLDivElement>();

  private lastBuiltVenueKey = '';
  private lastPathwaySignature = '';

  // Pointer click raycasting state
  private downX = 0;
  private downY = 0;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  // Performance monitoring
  private lastFrameTs = 0;
  private lastPerfReportTs = 0;
  private readonly frameDeltas: number[] = [];

  // Reusable scratch math objects (zero per-frame heap allocations)
  private readonly dummyObj = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly projVec = new THREE.Vector3();

  getCapabilities(): RendererCapabilities {
    return {
      mode: 'THREE_D',
      label: '3D Human Simulation',
      targetPhase: 'Phase 4',
      implemented: true,
      summary:
        'Instanced low-poly 3D human crowd in an elevated architectural venue with smooth OrbitControls.',
    };
  }

  init(container: HTMLElement, topology: VenueDetailResponse): void {
    this.dispose();
    this.topology = topology;
    this.webglUnavailableReason = null;

    const rect = container.getBoundingClientRect();
    this.width = rect.width > 0 ? Math.round(rect.width) : 800;
    this.height = rect.height > 0 ? Math.round(rect.height) : 480;

    container.innerHTML = '';
    container.style.position = 'relative';
    container.style.overflow = 'hidden';

    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      this.currentDpr = Math.min(1.5, window.devicePixelRatio || 1);
      renderer.setPixelRatio(this.currentDpr);
      renderer.setSize(this.width, this.height);
      this.shadowsActive = true;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.BasicShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.setAttribute('aria-label', '3D crowd simulation canvas');
      container.appendChild(renderer.domElement);
      this.renderer = renderer;

      renderer.domElement.addEventListener('pointerdown', this.onCanvasPointerDown);
      renderer.domElement.addEventListener('pointerup', this.onCanvasPointerUp);
    } catch (err) {
      this.webglUnavailableReason =
        err instanceof Error ? err.message : 'WebGL context is unavailable in this environment.';
      const fallback = document.createElement('div');
      fallback.style.padding = '24px';
      fallback.style.color = '#9ca3af';
      fallback.style.fontFamily = 'monospace';
      fallback.textContent = `3D WebGL viewport unavailable: ${this.webglUnavailableReason}`;
      container.appendChild(fallback);
      this.normalizedState = normalizeSimulationState(this.lastSnapshot, this.topology);
      return;
    }

    const labelsLayer = document.createElement('div');
    labelsLayer.style.position = 'absolute';
    labelsLayer.style.inset = '0';
    labelsLayer.style.pointerEvents = 'none';
    labelsLayer.style.overflow = 'hidden';
    container.appendChild(labelsLayer);
    this.labelsLayer = labelsLayer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x141518);
    scene.fog = new THREE.Fog(0x141518, 155, 340);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(42, this.width / this.height, 0.5, 550);
    this.camera = camera;

    const controls = new OrbitControls(camera, this.renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 16;
    controls.maxDistance = 230;
    controls.maxPolarAngle = Math.PI / 2 - 0.1;
    controls.minPolarAngle = 0.15;
    this.controls = controls;

    // Restrained studio lighting
    const hemi = new THREE.HemisphereLight(0xdbe1ea, 0x1d2026, 0.92);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xf6f3ee, 1.05);
    sun.position.set(42, 72, 38);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 512;
    sun.shadow.mapSize.height = 512;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 210;
    sun.shadow.camera.left = -75;
    sun.shadow.camera.right = 75;
    sun.shadow.camera.top = 75;
    sun.shadow.camera.bottom = -75;
    this.sunLight = sun;
    scene.add(sun);

    this.staticVenueGroup = new THREE.Group();
    this.pathwayGroup = new THREE.Group();
    this.zoneGroup = new THREE.Group();
    this.crowdGroup = new THREE.Group();
    scene.add(this.staticVenueGroup, this.pathwayGroup, this.zoneGroup, this.crowdGroup);

    this.initHeatmapPool(scene);
    this.initInstancedCrowd(this.crowdGroup);

    this.normalizedState = normalizeSimulationState(this.lastSnapshot, this.topology);
    if (this.normalizedState) {
      this.rebuildVenueScene(this.normalizedState);
      this.resetCameraToBounds(this.normalizedState);
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          this.resize(entry.contentRect.width, entry.contentRect.height);
        }
      });
      this.resizeObserver.observe(container);
    }

    this.startLoop();
  }

  render(snapshot: SimulationStateSnapshot): void {
    const prevVenue = this.normalizedState?.venueTemplate;
    this.lastSnapshot = snapshot;
    this.normalizedState = normalizeSimulationState(snapshot, this.topology);
    if (!this.normalizedState) return;

    this.interpolator.updateSnapshot(this.normalizedState, performance.now());
    this.updateAdaptiveQuality(this.normalizedState.agents.length);

    if (this.scene) {
      if (prevVenue !== this.normalizedState.venueTemplate || this.lastBuiltVenueKey !== this.normalizedState.venueTemplate) {
        this.rebuildVenueScene(this.normalizedState);
        this.resetCameraToBounds(this.normalizedState);
      } else {
        this.syncDynamicPathwayAndZoneStates(this.normalizedState);
      }
    }
  }

  setOptions(options: RenderOptions): void {
    this.options = { ...options };
    if (this.pathwayGroup) {
      this.pathwayGroup.visible = options.showPathways;
    }
    if (this.heatmapMesh) {
      this.heatmapMesh.visible = Boolean(options.showHeatmap);
    }
    if (this.labelsLayer) {
      this.labelsLayer.style.display = options.showLabels ? 'block' : 'none';
    }
    if (this.normalizedState) {
      this.updateHeatmapOverlay3D(this.normalizedState);
    }
  }

  applyCameraCommand(command: CameraCommand): void {
    if (!this.camera || !this.controls) return;
    if (command === 'reset' || command === 'fit') {
      if (this.normalizedState) {
        this.resetCameraToBounds(this.normalizedState);
      }
      return;
    }

    const offset = this.camera.position.clone().sub(this.controls.target);
    const factor = command === 'zoom-in' ? 0.78 : 1.28;
    const len = offset.length();
    const clamped = Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, len * factor));
    offset.setLength(clamped);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.width = Math.round(width);
    this.height = Math.round(height);
    if (this.camera) {
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
    }
    if (this.renderer) {
      this.renderer.setSize(this.width, this.height);
    }
  }

  dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.controls) {
      this.controls.dispose();
      this.controls = null;
    }
    this.clearVenueResources();
    for (const g of this.geometriesToDispose) g.dispose();
    for (const m of this.materialsToDispose) m.dispose();
    this.geometriesToDispose.length = 0;
    this.materialsToDispose.length = 0;

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('pointerdown', this.onCanvasPointerDown);
      this.renderer.domElement.removeEventListener('pointerup', this.onCanvasPointerUp);
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    if (this.labelsLayer) {
      this.labelsLayer.remove();
      this.labelsLayer = null;
    }
    this.labelElements.clear();
    this.zonePadMaterials.clear();
    this.zoneHitMeshes.length = 0;
    this.scene = null;
    this.camera = null;
    this.sunLight = null;
    this.staticVenueGroup = null;
    this.pathwayGroup = null;
    this.zoneGroup = null;
    this.crowdGroup = null;
    this.heatmapMesh = null;
    this.headMesh = null;
    this.torsoMesh = null;
    this.leftArmMesh = null;
    this.rightArmMesh = null;
    this.leftLegMesh = null;
    this.rightLegMesh = null;
    this.lastBuiltVenueKey = '';
    this.lastPathwaySignature = '';
    this.frameDeltas.length = 0;
    this.lastFrameTs = 0;
    this.interpolator.reset();
  }

  getDebugState(): {
    hasTopology: boolean;
    lastTick: number | null;
    activeAgents: number;
    webglReady: boolean;
    webglUnavailableReason: string | null;
  } {
    return {
      hasTopology: this.topology !== null,
      lastTick: this.lastSnapshot ? this.lastSnapshot.elapsed_ticks : null,
      activeAgents: this.interpolator.getActiveCount(),
      webglReady: this.renderer !== null,
      webglUnavailableReason: this.webglUnavailableReason,
    };
  }

  private onCanvasPointerDown = (e: PointerEvent): void => {
    this.downX = e.clientX;
    this.downY = e.clientY;
  };

  private onCanvasPointerUp = (e: PointerEvent): void => {
    if (!this.renderer || !this.camera || !this.options.onSelectZone) return;
    if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) >= 5) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hitTargets = this.zoneHitMeshes.map((entry) => entry.mesh);
    const hits = this.raycaster.intersectObjects(hitTargets, false);
    if (hits.length > 0) {
      const hitMesh = hits[0].object;
      const matched = this.zoneHitMeshes.find((entry) => entry.mesh === hitMesh);
      if (matched) {
        this.options.onSelectZone(matched.zoneId);
      }
    }
  };

  private updateAdaptiveQuality(agentCount: number): void {
    if (!this.renderer) return;
    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const desiredDpr = agentCount > 350 ? 1.0 : Math.min(1.5, rawDpr);
    if (Math.abs(desiredDpr - this.currentDpr) > 0.05) {
      this.currentDpr = desiredDpr;
      this.renderer.setPixelRatio(desiredDpr);
      this.renderer.setSize(this.width, this.height, false);
    }

    const wantShadows = agentCount <= 250;
    if (wantShadows !== this.shadowsActive) {
      this.shadowsActive = wantShadows;
      this.renderer.shadowMap.enabled = wantShadows;
      if (this.sunLight) this.sunLight.castShadow = wantShadows;
    }
  }

  private initHeatmapPool(scene: THREE.Scene): void {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const inst = new THREE.InstancedMesh(geo, mat, MAX_HEATMAP_CELLS);
    inst.count = 0;
    inst.visible = Boolean(this.options.showHeatmap);
    inst.frustumCulled = false;
    scene.add(inst);
    this.heatmapMesh = inst;
    this.geometriesToDispose.push(geo);
    this.materialsToDispose.push(mat);
  }

  private initInstancedCrowd(group: THREE.Group): void {
    const headGeo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
    const torsoGeo = new THREE.BoxGeometry(0.6, 0.76, 0.32);
    const armGeo = new THREE.BoxGeometry(0.18, 0.64, 0.18);
    armGeo.translate(0, -0.29, 0);
    const legGeo = new THREE.BoxGeometry(0.2, 0.72, 0.22);
    legGeo.translate(0, -0.36, 0);

    const headMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const torsoMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const armMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const legMat = new THREE.MeshLambertMaterial({ color: 0x2d3440 });

    this.geometriesToDispose.push(headGeo, torsoGeo, armGeo, legGeo);
    this.materialsToDispose.push(headMat, torsoMat, armMat, legMat);

    const makeInstanced = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const m = new THREE.InstancedMesh(geo, mat, MAX_AGENTS);
      m.count = 0;
      m.castShadow = true;
      m.frustumCulled = false;
      return m;
    };

    this.headMesh = makeInstanced(headGeo, headMat);
    this.torsoMesh = makeInstanced(torsoGeo, torsoMat);
    this.leftArmMesh = makeInstanced(armGeo, armMat);
    this.rightArmMesh = makeInstanced(armGeo, armMat);
    this.leftLegMesh = makeInstanced(legGeo, legMat);
    this.rightLegMesh = makeInstanced(legGeo, legMat);

    group.add(
      this.headMesh,
      this.torsoMesh,
      this.leftArmMesh,
      this.rightArmMesh,
      this.leftLegMesh,
      this.rightLegMesh,
    );
  }

  private clearVenueResources(): void {
    if (this.staticVenueGroup) this.staticVenueGroup.clear();
    if (this.pathwayGroup) this.pathwayGroup.clear();
    if (this.zoneGroup) this.zoneGroup.clear();
    this.zonePadMaterials.clear();
    this.zoneHitMeshes.length = 0;
    for (const g of this.venueGeometries) g.dispose();
    for (const m of this.venueMaterials) m.dispose();
    this.venueGeometries.length = 0;
    this.venueMaterials.length = 0;
  }

  private trackVenueMesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
    this.venueGeometries.push(geo);
    this.venueMaterials.push(mat);
    return new THREE.Mesh(geo, mat);
  }

  private rebuildVenueScene(state: NormalizedSimulationState): void {
    if (!this.staticVenueGroup || !this.pathwayGroup || !this.zoneGroup) return;
    this.clearVenueResources();
    this.lastBuiltVenueKey = state.venueTemplate;

    const w = state.worldBounds.width + 10;
    const h = state.worldBounds.height + 10;

    // Ground plaza slab
    const floorGeo = new THREE.BoxGeometry(w, 0.5, h);
    const floorMat = new THREE.MeshLambertMaterial({ color: 0x1a1c20 });
    const floor = this.trackVenueMesh(floorGeo, floorMat);
    floor.position.set(0, -0.25, 0);
    floor.receiveShadow = true;
    this.staticVenueGroup.add(floor);

    const grid = new THREE.GridHelper(Math.max(w, h), Math.round(Math.max(w, h) / 10), 0x262a33, 0x20232a);
    grid.position.y = 0.015;
    this.staticVenueGroup.add(grid);

    // Perimeter campus/venue fencing
    const wallMat = new THREE.MeshLambertMaterial({ color: 0x2c3038 });
    this.venueMaterials.push(wallMat);
    const wallThick = 0.7;
    const wallH = 2.0;
    const nsGeo = new THREE.BoxGeometry(w, wallH, wallThick);
    const ewGeo = new THREE.BoxGeometry(wallThick, wallH, h);
    this.venueGeometries.push(nsGeo, ewGeo);

    const northWall = new THREE.Mesh(nsGeo, wallMat);
    northWall.position.set(0, wallH / 2, -h / 2);
    const southWall = new THREE.Mesh(nsGeo, wallMat);
    southWall.position.set(0, wallH / 2, h / 2);
    const westWall = new THREE.Mesh(ewGeo, wallMat);
    westWall.position.set(-w / 2, wallH / 2, 0);
    const eastWall = new THREE.Mesh(ewGeo, wallMat);
    eastWall.position.set(w / 2, wallH / 2, 0);
    this.staticVenueGroup.add(northWall, southWall, westWall, eastWall);

    // Subtle campus trees on outer perimeter for College Fest / Large Public Event grounds
    if (state.venueTemplate === 'COLLEGE_FEST' || state.venueTemplate === 'LARGE_PUBLIC_EVENT') {
      const trunkGeo = new THREE.CylinderGeometry(0.28, 0.35, 1.8, 6);
      const foliageGeo = new THREE.DodecahedronGeometry(1.4, 0);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4b3d30 });
      const foliageMat = new THREE.MeshLambertMaterial({ color: 0x2a4031 });
      this.venueGeometries.push(trunkGeo, foliageGeo);
      this.venueMaterials.push(trunkMat, foliageMat);

      const treeOffsets = [
        [-w * 0.44, -h * 0.42],
        [w * 0.44, -h * 0.42],
        [-w * 0.44, h * 0.42],
        [w * 0.44, h * 0.42],
        [-w * 0.44, 0],
        [0, -h * 0.44],
        [0, h * 0.44],
      ];
      for (const [tx, tz] of treeOffsets) {
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(tx, 0.9, tz);
        const crown = new THREE.Mesh(foliageGeo, foliageMat);
        crown.position.set(tx, 2.4, tz);
        this.staticVenueGroup.add(trunk, crown);
      }
    }

    this.buildZonesAndLabels(state);
    this.buildPathways(state);
    this.updateHeatmapOverlay3D(state);
  }

  private buildZonesAndLabels(state: NormalizedSimulationState): void {
    if (!this.zoneGroup) return;
    if (this.labelsLayer) {
      this.labelsLayer.innerHTML = '';
      this.labelElements.clear();
    }

    for (const z of state.zones) {
      const pos = toThreeWorldPosition(z.x, z.y, state.worldBounds);
      const padGeo = new THREE.BoxGeometry(z.width, 0.2, z.height);
      const padMat = new THREE.MeshLambertMaterial({
        color: getZonePadColor(z.zoneType, z.status),
      });
      const pad = this.trackVenueMesh(padGeo, padMat);
      pad.position.set(pos.x, 0.1, pos.z);
      pad.receiveShadow = true;
      this.zoneGroup.add(pad);
      this.zonePadMaterials.set(z.id, { mat: padMat, zoneType: z.zoneType });
      this.zoneHitMeshes.push({ mesh: pad, zoneId: z.id });

      this.addZoneArchitecture(z, pos.x, pos.z);

      if (this.labelsLayer) {
        const div = document.createElement('div');
        div.style.position = 'absolute';
        div.style.transform = 'translate(-50%, -100%)';
        div.style.padding = '2px 6px';
        div.style.borderRadius = '2px';
        div.style.background = 'rgba(20, 21, 24, 0.88)';
        div.style.border = '1px solid #30353f';
        div.style.color = '#e4e7ec';
        div.style.fontSize = '10px';
        div.style.fontFamily = 'JetBrains Mono, SFMono-Regular, monospace';
        div.style.whiteSpace = 'nowrap';
        div.textContent = `${z.name} (${z.occupancy}/${z.capacity})`;
        this.labelsLayer.appendChild(div);
        this.labelElements.set(z.id, div);
      }
    }
  }

  private addZoneArchitecture(z: NormalizedZone, wx: number, wz: number): void {
    if (!this.zoneGroup) return;

    if (z.zoneType === 'FOOD_STALL' || z.zoneType === 'TICKET_COUNTER' || z.zoneType === 'EXHIBITION_BOOTH') {
      const bodyGeo = new THREE.BoxGeometry(4.4, 2.1, 2.2);
      const bodyMat = new THREE.MeshLambertMaterial({ color: 0x353a43 });
      const body = this.trackVenueMesh(bodyGeo, bodyMat);
      body.position.set(wx, 1.1, wz - 1.3);
      body.castShadow = true;

      const counterGeo = new THREE.BoxGeometry(4.6, 0.9, 0.7);
      const counterMat = new THREE.MeshLambertMaterial({ color: 0x4c5360 });
      const counter = this.trackVenueMesh(counterGeo, counterMat);
      counter.position.set(wx, 0.5, wz - 0.1);

      const roofGeo = new THREE.BoxGeometry(5.0, 0.3, 2.9);
      const roofColor = z.zoneType === 'FOOD_STALL' ? 0xa6833c : 0x5c7591;
      const roofMat = new THREE.MeshLambertMaterial({ color: roofColor });
      const roof = this.trackVenueMesh(roofGeo, roofMat);
      roof.position.set(wx, 2.35, wz - 1.1);
      roof.castShadow = true;

      this.zoneGroup.add(body, counter, roof);
    } else if (z.zoneType === 'ENTRANCE' || z.zoneType === 'EXIT' || z.zoneType === 'EMERGENCY_EXIT') {
      const gateColor = z.zoneType === 'ENTRANCE' ? 0x3f9f63 : 0x5c9cad;
      const postGeo = new THREE.BoxGeometry(0.55, 3.0, 0.55);
      const postMat = new THREE.MeshLambertMaterial({ color: gateColor });
      this.venueGeometries.push(postGeo);
      this.venueMaterials.push(postMat);

      const leftPost = new THREE.Mesh(postGeo, postMat);
      leftPost.position.set(wx - 2.6, 1.5, wz);
      const rightPost = new THREE.Mesh(postGeo, postMat);
      rightPost.position.set(wx + 2.6, 1.5, wz);

      const beamGeo = new THREE.BoxGeometry(5.8, 0.45, 0.65);
      const beam = this.trackVenueMesh(beamGeo, postMat);
      beam.position.set(wx, 3.1, wz);

      this.zoneGroup.add(leftPost, rightPost, beam);
    } else if (z.zoneType === 'STAGE' || z.zoneType === 'ARENA' || z.zoneType === 'RELIGIOUS_CONGREGATION') {
      const stageGeo = new THREE.BoxGeometry(z.width * 0.72, 0.95, z.height * 0.48);
      const stageMat = new THREE.MeshLambertMaterial({ color: 0x323741 });
      const stage = this.trackVenueMesh(stageGeo, stageMat);
      stage.position.set(wx, 0.55, wz - z.height * 0.16);
      stage.receiveShadow = true;

      const backdropGeo = new THREE.BoxGeometry(z.width * 0.68, 2.8, 0.45);
      const backdropMat = new THREE.MeshLambertMaterial({ color: 0x262b34 });
      const backdrop = this.trackVenueMesh(backdropGeo, backdropMat);
      backdrop.position.set(wx, 2.2, wz - z.height * 0.36);

      const spkGeo = new THREE.BoxGeometry(0.9, 1.8, 0.8);
      const spkMat = new THREE.MeshLambertMaterial({ color: 0x1a1d23 });
      this.venueGeometries.push(spkGeo);
      this.venueMaterials.push(spkMat);
      const leftSpk = new THREE.Mesh(spkGeo, spkMat);
      leftSpk.position.set(wx - z.width * 0.3, 1.9, wz - z.height * 0.25);
      const rightSpk = new THREE.Mesh(spkGeo, spkMat);
      rightSpk.position.set(wx + z.width * 0.3, 1.9, wz - z.height * 0.25);

      this.zoneGroup.add(stage, backdrop, leftSpk, rightSpk);
    } else if (z.zoneType === 'MEDICAL') {
      const boothGeo = new THREE.BoxGeometry(3.8, 2.2, 3.0);
      const boothMat = new THREE.MeshLambertMaterial({ color: 0xd1d6de });
      const booth = this.trackVenueMesh(boothGeo, boothMat);
      booth.position.set(wx, 1.2, wz);

      const crossMat = new THREE.MeshLambertMaterial({ color: 0xcf524e });
      const c1 = this.trackVenueMesh(new THREE.BoxGeometry(1.5, 0.2, 0.42), crossMat);
      c1.position.set(wx, 2.4, wz);
      const c2 = this.trackVenueMesh(new THREE.BoxGeometry(0.42, 0.2, 1.5), crossMat);
      c2.position.set(wx, 2.4, wz);
      this.zoneGroup.add(booth, c1, c2);
    }
  }

  private buildPathways(state: NormalizedSimulationState): void {
    if (!this.pathwayGroup) return;
    this.pathwayGroup.clear();
    this.pathwayGroup.visible = this.options.showPathways;

    this.lastPathwaySignature = state.pathways
      .map((p) => `${p.key}:${p.status ?? (p.blocked ? 'BLOCKED' : 'OPEN')}`)
      .join('|');

    for (const p of state.pathways) {
      const p1 = toThreeWorldPosition(p.x1, p.y1, state.worldBounds);
      const p2 = toThreeWorldPosition(p.x2, p.y2, state.worldBounds);
      const dx = p2.x - p1.x;
      const dz = p2.z - p1.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.5) continue;

      const status = p.status ?? (p.blocked ? 'BLOCKED' : 'OPEN');
      const roadColor =
        status === 'BLOCKED'
          ? 0x6b2828
          : status === 'CONGESTED'
            ? 0x7d4c26
            : status === 'EMERGENCY_ONLY'
              ? 0x264852
              : 0x262a32;
      const roadGeo = new THREE.BoxGeometry(length, 0.06, status === 'CONGESTED' ? 2.5 : 2.1);
      const roadMat = new THREE.MeshLambertMaterial({ color: roadColor });
      const road = this.trackVenueMesh(roadGeo, roadMat);
      road.position.set((p1.x + p2.x) / 2, 0.04, (p1.z + p2.z) / 2);
      road.rotation.y = -Math.atan2(dz, dx);
      road.receiveShadow = true;
      this.pathwayGroup.add(road);

      if (p.blocked || status === 'BLOCKED') {
        const barrierGeo = new THREE.BoxGeometry(0.9, 1.1, 2.4);
        const barrierMat = new THREE.MeshLambertMaterial({ color: 0xcf524e });
        const barrier = this.trackVenueMesh(barrierGeo, barrierMat);
        barrier.position.set((p1.x + p2.x) / 2, 0.6, (p1.z + p2.z) / 2);
        barrier.rotation.y = -Math.atan2(dz, dx);
        this.pathwayGroup.add(barrier);
      }
    }
  }

  private updateHeatmapOverlay3D(state: NormalizedSimulationState): void {
    const showHeatmap = Boolean(this.options.showHeatmap);
    const elevT = state.thresholds?.elevated_ratio ?? 0.4;
    const highT = state.thresholds?.high_ratio ?? 0.75;
    const critT = state.thresholds?.critical_ratio ?? 0.95;

    for (const z of state.zones) {
      const entry = this.zonePadMaterials.get(z.id);
      if (!entry) continue;
      if (z.hazardous) {
        entry.mat.color.setHex(0x802b29);
      } else if (showHeatmap && z.status !== 'CLOSED') {
        if (z.occupancyRatio >= critT) entry.mat.color.setHex(0x8f2e2b);
        else if (z.occupancyRatio >= highT) entry.mat.color.setHex(0x915129);
        else if (z.occupancyRatio >= elevT) entry.mat.color.setHex(0x826525);
        else entry.mat.color.setHex(0x285c3a);
      } else {
        entry.mat.color.setHex(getZonePadColor(entry.zoneType, z.status));
      }
    }

    if (!this.heatmapMesh) return;
    if (!showHeatmap || !state.densityGrid) {
      this.heatmapMesh.count = 0;
      this.heatmapMesh.visible = false;
      return;
    }

    this.heatmapMesh.visible = true;
    const grid = state.densityGrid;
    const maxCells = Math.min(MAX_HEATMAP_CELLS, grid.length);
    let visibleIdx = 0;

    for (let i = 0; i < maxCells; i++) {
      const cell = grid[i];
      if (cell.agent_count <= 0 && cell.level === 'NORMAL') continue;
      const wp = toThreeWorldPosition(cell.x, cell.y, state.worldBounds);
      this.dummyObj.position.set(wp.x, 0.03, wp.z);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(cell.width_m * 0.92, 1, cell.height_m * 0.92);
      this.dummyObj.updateMatrix();
      this.heatmapMesh.setMatrixAt(visibleIdx, this.dummyObj.matrix);

      const hex =
        cell.level === 'CRITICAL'
          ? 0xcf524e
          : cell.level === 'HIGH'
            ? 0xd0773b
            : cell.level === 'ELEVATED'
              ? 0xc79a3b
              : 0x3f9f63;
      this.tmpColor.setHex(hex);
      this.heatmapMesh.setColorAt(visibleIdx, this.tmpColor);
      visibleIdx += 1;
    }

    this.heatmapMesh.count = visibleIdx;
    this.heatmapMesh.instanceMatrix.needsUpdate = true;
    if (this.heatmapMesh.instanceColor) {
      this.heatmapMesh.instanceColor.needsUpdate = true;
    }
  }

  private syncDynamicPathwayAndZoneStates(state: NormalizedSimulationState): void {
    const sig = state.pathways
      .map((p) => `${p.key}:${p.status ?? (p.blocked ? 'BLOCKED' : 'OPEN')}`)
      .join('|');
    if (sig !== this.lastPathwaySignature) {
      this.buildPathways(state);
    }
    this.updateHeatmapOverlay3D(state);
    for (const z of state.zones) {
      const el = this.labelElements.get(z.id);
      if (el) {
        el.textContent = `${z.name} (${z.occupancy}/${z.capacity})`;
      }
    }
  }

  private resetCameraToBounds(state: NormalizedSimulationState): void {
    if (!this.camera || !this.controls) return;
    const span = Math.max(state.worldBounds.width, state.worldBounds.height);
    this.controls.target.set(0, 0, 0);
    this.camera.position.set(-span * 0.16, span * 0.78, span * 0.68);
    this.controls.update();
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (this.lastFrameTs > 0) {
        const dt = nowMs - this.lastFrameTs;
        if (dt > 0 && dt < 2000) {
          this.frameDeltas.push(dt);
          if (this.frameDeltas.length > 60) {
            this.frameDeltas.shift();
          }
        }
      }
      this.lastFrameTs = nowMs;

      this.renderFrame(nowMs);
      this.emitPerformanceStats(nowMs);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private emitPerformanceStats(nowMs: number): void {
    if (!this.options.onPerformanceUpdate || nowMs - this.lastPerfReportTs < 500 || this.frameDeltas.length < 3) {
      return;
    }
    this.lastPerfReportTs = nowMs;
    const sorted = [...this.frameDeltas].sort((a, b) => a - b);
    const p50 = sorted[Math.floor((sorted.length - 1) * 0.5)];
    const p95 = sorted[Math.floor((sorted.length - 1) * 0.95)];
    const avg = sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
    const agentCount = this.interpolator.getActiveCount();
    const qualityTier: RenderPerformanceStats['qualityTier'] =
      agentCount > 750 ? 'ADAPTIVE' : agentCount > 250 ? 'BALANCED' : 'HIGH';
    const memPerf = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const jsHeapMb = memPerf ? Math.round((memPerf.usedJSHeapSize / (1024 * 1024)) * 10) / 10 : null;

    this.options.onPerformanceUpdate({
      mode: 'THREE_D',
      fps: avg > 0 ? Math.round((1000 / avg) * 10) / 10 : 0,
      frameP50Ms: Math.round(p50 * 10) / 10,
      frameP95Ms: Math.round(p95 * 10) / 10,
      agentCount,
      qualityTier,
      jsHeapMb,
    });
  }

  private renderFrame(nowMs: number): void {
    if (!this.renderer || !this.scene || !this.camera || !this.controls) return;
    this.controls.update();

    if (this.normalizedState) {
      this.updateCrowdInstances(nowMs);
      if (this.options.showLabels) {
        this.updateLabelProjections(this.normalizedState);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  private updateCrowdInstances(nowMs: number): void {
    if (
      !this.normalizedState ||
      !this.headMesh ||
      !this.torsoMesh ||
      !this.leftArmMesh ||
      !this.rightArmMesh ||
      !this.leftLegMesh ||
      !this.rightLegMesh
    ) {
      return;
    }

    const isPaused = this.normalizedState.simulationStatus === 'PAUSED';
    const agents = this.interpolator.sample(nowMs, isPaused);
    const count = Math.min(MAX_AGENTS, agents.length);
    const compactLod = count > 750;

    this.headMesh.count = count;
    this.torsoMesh.count = count;
    this.leftArmMesh.count = compactLod ? 0 : count;
    this.rightArmMesh.count = compactLod ? 0 : count;
    this.leftLegMesh.count = count;
    this.rightLegMesh.count = count;

    const bounds = this.normalizedState.worldBounds;
    const dummy = this.dummyObj;

    for (let i = 0; i < count; i++) {
      const a = agents[i];
      const worldPos = toThreeWorldPosition(a.x, a.y, bounds);
      const yaw = Math.PI / 2 - a.heading;
      const swing = a.isMoving ? Math.sin(a.walkPhase) * 0.55 : 0;
      const bob = a.isMoving ? Math.abs(Math.sin(a.walkPhase)) * 0.08 : 0;
      const s = 0.85 + 0.15 * a.opacity;
      const shirtHex = getStateShirtColor(a.id, a.state);

      // Torso
      dummy.position.set(worldPos.x, 1.12 * s + bob, worldPos.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.torsoMesh.setMatrixAt(i, dummy.matrix);
      this.tmpColor.setHex(shirtHex);
      this.torsoMesh.setColorAt(i, this.tmpColor);

      // Head
      dummy.position.set(worldPos.x, 1.74 * s + bob, worldPos.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.headMesh.setMatrixAt(i, dummy.matrix);
      this.tmpColor.setHex(SKIN_TONES[Math.abs(a.id) % SKIN_TONES.length]);
      this.headMesh.setColorAt(i, this.tmpColor);

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const hipOffset = 0.15 * s;

      if (!compactLod) {
        const sideOffset = 0.4 * s;
        dummy.position.set(worldPos.x - cosY * sideOffset, 1.44 * s + bob, worldPos.z + sinY * sideOffset);
        dummy.rotation.set(-swing * 0.8, yaw, 0, 'YXZ');
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this.leftArmMesh.setMatrixAt(i, dummy.matrix);
        this.tmpColor.setHex(shirtHex);
        this.leftArmMesh.setColorAt(i, this.tmpColor);

        dummy.position.set(worldPos.x + cosY * sideOffset, 1.44 * s + bob, worldPos.z - sinY * sideOffset);
        dummy.rotation.set(swing * 0.8, yaw, 0, 'YXZ');
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this.rightArmMesh.setMatrixAt(i, dummy.matrix);
        this.rightArmMesh.setColorAt(i, this.tmpColor);
      }

      // Legs
      dummy.position.set(worldPos.x - cosY * hipOffset, 0.74 * s + bob, worldPos.z + sinY * hipOffset);
      dummy.rotation.set(swing, yaw, 0, 'YXZ');
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.leftLegMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(worldPos.x + cosY * hipOffset, 0.74 * s + bob, worldPos.z - sinY * hipOffset);
      dummy.rotation.set(-swing, yaw, 0, 'YXZ');
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.rightLegMesh.setMatrixAt(i, dummy.matrix);
    }

    this.headMesh.instanceMatrix.needsUpdate = true;
    this.torsoMesh.instanceMatrix.needsUpdate = true;
    this.leftLegMesh.instanceMatrix.needsUpdate = true;
    this.rightLegMesh.instanceMatrix.needsUpdate = true;
    if (!compactLod) {
      this.leftArmMesh.instanceMatrix.needsUpdate = true;
      this.rightArmMesh.instanceMatrix.needsUpdate = true;
      if (this.leftArmMesh.instanceColor) this.leftArmMesh.instanceColor.needsUpdate = true;
      if (this.rightArmMesh.instanceColor) this.rightArmMesh.instanceColor.needsUpdate = true;
    }
    if (this.torsoMesh.instanceColor) this.torsoMesh.instanceColor.needsUpdate = true;
    if (this.headMesh.instanceColor) this.headMesh.instanceColor.needsUpdate = true;
  }

  private updateLabelProjections(state: NormalizedSimulationState): void {
    if (!this.camera || !this.labelsLayer) return;

    const placedBoxes: Array<{ x: number; y: number }> = [];

    for (const z of state.zones) {
      const el = this.labelElements.get(z.id);
      if (!el) continue;
      const wp = toThreeWorldPosition(z.x, z.y, state.worldBounds);
      this.projVec.set(wp.x, 3.6, wp.z).project(this.camera);

      if (this.projVec.z > 1 || this.projVec.z < -1) {
        el.style.display = 'none';
        continue;
      }

      const sx = (this.projVec.x * 0.5 + 0.5) * this.width;
      let sy = (-this.projVec.y * 0.5 + 0.5) * this.height;
      if (sx < -40 || sx > this.width + 40 || sy < -20 || sy > this.height + 20) {
        el.style.display = 'none';
        continue;
      }

      // Vertical collision avoidance so adjacent zone labels never overlap
      for (const p of placedBoxes) {
        if (Math.abs(p.x - sx) < 138 && Math.abs(p.y - sy) < 22) {
          sy -= 22;
        }
      }
      placedBoxes.push({ x: sx, y: sy });

      el.style.display = 'block';
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
    }
  }
}
