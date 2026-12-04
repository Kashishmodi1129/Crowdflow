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
  RendererCapabilities,
} from './types';

const MAX_AGENTS = 2500;

const CLOTHING_PALETTE = [
  0x3b82f6,
  0x0ea5e9,
  0x14b8a6,
  0x6366f1,
  0x8b5cf6,
  0x64748b,
  0x38bdf8,
];

const SKIN_TONES = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];

function getStateShirtColor(agentId: number, state: AgentStateName): number {
  switch (state) {
    case 'EVACUATING':
      return 0xf85149;
    case 'QUEUED':
      return 0xd29922;
    case 'WAITING':
      return 0xdb6d28;
    case 'SERVICING':
      return 0x2ea043;
    case 'ARRIVING':
      return 0x39c5cf;
    default:
      return CLOTHING_PALETTE[Math.abs(agentId) % CLOTHING_PALETTE.length];
  }
}

function getZonePadColor(zoneType: string, status: string): number {
  if (status === 'CLOSED') return 0x3b4452;
  if (status === 'OVERLOADED') return 0x7f1d1d;
  if (status === 'CONGESTED') return 0x78530f;
  switch (zoneType) {
    case 'ENTRANCE':
      return 0x1e462a;
    case 'EXIT':
    case 'EMERGENCY_EXIT':
      return 0x164e54;
    case 'FOOD_STALL':
    case 'TICKET_COUNTER':
    case 'EXHIBITION_BOOTH':
      return 0x4b3b18;
    case 'SECURITY_CHECK':
      return 0x1d3557;
    case 'MEDICAL':
      return 0x5c1d24;
    case 'STAGE':
    case 'ARENA':
    case 'RELIGIOUS_CONGREGATION':
      return 0x1c2c42;
    default:
      return 0x1f2836;
  }
}

/**
 * 3D Low-Poly Human Simulation Renderer built with Three.js:
 * - Instanced low-poly humanoids (head, torso, arms, legs) with walking animation
 * - Procedural venue floor, perimeter walls, pathways, stalls, entrances & exits
 * - Orbit / zoom / pan camera controls clamped above floor level
 */
export class ThreeDRenderer implements ISimulationRenderer {
  private labelsLayer: HTMLDivElement | null = null;
  private topology: VenueDetailResponse | null = null;
  private lastSnapshot: SimulationStateSnapshot | null = null;
  private normalizedState: NormalizedSimulationState | null = null;
  private readonly interpolator = new AgentInterpolator(260);

  private options: RenderOptions = {
    showLabels: true,
    showPathways: true,
    showAgentIds: false,
    showHeatmap: false,
  };

  private width = 800;
  private height = 500;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private webglUnavailableReason: string | null = null;

  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private controls: OrbitControls | null = null;

  private staticVenueGroup: THREE.Group | null = null;
  private pathwayGroup: THREE.Group | null = null;
  private heatmapGroup: THREE.Group | null = null;
  private zoneGroup: THREE.Group | null = null;
  private crowdGroup: THREE.Group | null = null;
  private readonly zonePadMaterials = new Map<number, { mat: THREE.MeshStandardMaterial; zoneType: string }>();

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
  private readonly heatmapGeometries: THREE.BufferGeometry[] = [];
  private readonly heatmapMaterials: THREE.Material[] = [];
  private readonly labelElements = new Map<number, HTMLDivElement>();

  private lastBuiltVenueKey = '';
  private lastPathwaySignature = '';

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
        'Instanced low-poly 3D human crowd in an isometric/top-down procedural venue with OrbitControls.',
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
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(this.width, this.height);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.setAttribute('aria-label', '3D crowd simulation canvas');
      container.appendChild(renderer.domElement);
      this.renderer = renderer;
    } catch (err) {
      this.webglUnavailableReason =
        err instanceof Error ? err.message : 'WebGL context is unavailable in this environment.';
      const fallback = document.createElement('div');
      fallback.style.padding = '24px';
      fallback.style.color = '#9ba8b8';
      fallback.style.fontFamily = 'monospace';
      fallback.textContent = `3D WebGL viewport unavailable: ${this.webglUnavailableReason}`;
      container.appendChild(fallback);
      this.normalizedState = normalizeSimulationState(this.lastSnapshot, this.topology);
      return;
    }

    // Crisp 2D-projected HTML labels overlay
    const labelsLayer = document.createElement('div');
    labelsLayer.style.position = 'absolute';
    labelsLayer.style.inset = '0';
    labelsLayer.style.pointerEvents = 'none';
    labelsLayer.style.overflow = 'hidden';
    container.appendChild(labelsLayer);
    this.labelsLayer = labelsLayer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d12);
    scene.fog = new THREE.Fog(0x090d12, 140, 320);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(44, this.width / this.height, 0.5, 600);
    this.camera = camera;

    const controls = new OrbitControls(camera, this.renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 14;
    controls.maxDistance = 240;
    // Clamp polar angle so camera can never dip underneath the venue floor.
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.minPolarAngle = 0.12;
    this.controls = controls;

    // Lighting
    const hemi = new THREE.HemisphereLight(0xcbe2ff, 0x1a2230, 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff6ea, 1.35);
    sun.position.set(45, 75, 42);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 220;
    sun.shadow.camera.left = -75;
    sun.shadow.camera.right = 75;
    sun.shadow.camera.top = 75;
    sun.shadow.camera.bottom = -75;
    scene.add(sun);

    this.staticVenueGroup = new THREE.Group();
    this.pathwayGroup = new THREE.Group();
    this.heatmapGroup = new THREE.Group();
    this.heatmapGroup.visible = Boolean(this.options.showHeatmap);
    this.zoneGroup = new THREE.Group();
    this.crowdGroup = new THREE.Group();
    scene.add(this.staticVenueGroup, this.pathwayGroup, this.heatmapGroup, this.zoneGroup, this.crowdGroup);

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
    if (this.heatmapGroup) {
      this.heatmapGroup.visible = Boolean(options.showHeatmap);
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
    this.scene = null;
    this.camera = null;
    this.staticVenueGroup = null;
    this.pathwayGroup = null;
    this.heatmapGroup = null;
    this.zoneGroup = null;
    this.crowdGroup = null;
    this.headMesh = null;
    this.torsoMesh = null;
    this.leftArmMesh = null;
    this.rightArmMesh = null;
    this.leftLegMesh = null;
    this.rightLegMesh = null;
    this.lastBuiltVenueKey = '';
    this.lastPathwaySignature = '';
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

  private initInstancedCrowd(group: THREE.Group): void {
    const headGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const torsoGeo = new THREE.BoxGeometry(0.62, 0.78, 0.34);
    // Shift arm/leg pivot to top shoulder/hip so X rotation swings naturally.
    const armGeo = new THREE.BoxGeometry(0.2, 0.68, 0.2);
    armGeo.translate(0, -0.31, 0);
    const legGeo = new THREE.BoxGeometry(0.22, 0.74, 0.24);
    legGeo.translate(0, -0.37, 0);

    const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const torsoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
    const armMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x263447, roughness: 0.85 });

    this.geometriesToDispose.push(headGeo, torsoGeo, armGeo, legGeo);
    this.materialsToDispose.push(headMat, torsoMat, armMat, legMat);

    const makeInstanced = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const m = new THREE.InstancedMesh(geo, mat, MAX_AGENTS);
      m.count = 0;
      m.castShadow = true;
      m.receiveShadow = true;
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
    this.clearHeatmapResources();
    this.zonePadMaterials.clear();
    for (const g of this.venueGeometries) g.dispose();
    for (const m of this.venueMaterials) m.dispose();
    this.venueGeometries.length = 0;
    this.venueMaterials.length = 0;
  }

  private clearHeatmapResources(): void {
    if (this.heatmapGroup) this.heatmapGroup.clear();
    for (const g of this.heatmapGeometries) g.dispose();
    for (const m of this.heatmapMaterials) m.dispose();
    this.heatmapGeometries.length = 0;
    this.heatmapMaterials.length = 0;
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

    const w = state.worldBounds.width + 12;
    const h = state.worldBounds.height + 12;

    // Ground slab
    const floorGeo = new THREE.BoxGeometry(w, 0.6, h);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0d131b, roughness: 0.92 });
    const floor = this.trackVenueMesh(floorGeo, floorMat);
    floor.position.set(0, -0.3, 0);
    floor.receiveShadow = true;
    this.staticVenueGroup.add(floor);

    const grid = new THREE.GridHelper(Math.max(w, h), Math.round(Math.max(w, h) / 10), 0x223042, 0x161f2b);
    grid.position.y = 0.02;
    this.staticVenueGroup.add(grid);

    // Perimeter boundary walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x243040, roughness: 0.85 });
    this.venueMaterials.push(wallMat);
    const wallThick = 0.9;
    const wallH = 2.6;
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

    this.buildZonesAndLabels(state);
    this.buildPathways(state);
  }

  private buildZonesAndLabels(state: NormalizedSimulationState): void {
    if (!this.zoneGroup) return;
    if (this.labelsLayer) {
      this.labelsLayer.innerHTML = '';
      this.labelElements.clear();
    }

    for (const z of state.zones) {
      const pos = toThreeWorldPosition(z.x, z.y, state.worldBounds);
      const padGeo = new THREE.BoxGeometry(z.width, 0.22, z.height);
      const padMat = new THREE.MeshStandardMaterial({
        color: getZonePadColor(z.zoneType, z.status),
        roughness: 0.88,
      });
      const pad = this.trackVenueMesh(padGeo, padMat);
      pad.position.set(pos.x, 0.11, pos.z);
      pad.receiveShadow = true;
      this.zoneGroup.add(pad);
      this.zonePadMaterials.set(z.id, { mat: padMat, zoneType: z.zoneType });

      this.addZoneArchitecture(z, pos.x, pos.z);

      if (this.labelsLayer) {
        const div = document.createElement('div');
        div.style.position = 'absolute';
        div.style.transform = 'translate(-50%, -100%)';
        div.style.padding = '2px 6px';
        div.style.borderRadius = '3px';
        div.style.background = 'rgba(11, 15, 20, 0.82)';
        div.style.border = '1px solid rgba(50, 64, 84, 0.8)';
        div.style.color = '#e6edf3';
        div.style.fontSize = '10.5px';
        div.style.fontFamily = 'monospace';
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
      // Kiosk counter + angled canopy roof
      const bodyGeo = new THREE.BoxGeometry(4.2, 2.2, 2.4);
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
      const body = this.trackVenueMesh(bodyGeo, bodyMat);
      body.position.set(wx, 1.2, wz - 1.2);
      body.castShadow = true;

      const roofGeo = new THREE.BoxGeometry(4.8, 0.35, 3.0);
      const roofColor = z.zoneType === 'FOOD_STALL' ? 0xd29922 : 0x388bfd;
      const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.65 });
      const roof = this.trackVenueMesh(roofGeo, roofMat);
      roof.position.set(wx, 2.5, wz - 1.2);
      roof.castShadow = true;

      this.zoneGroup.add(body, roof);
    } else if (z.zoneType === 'ENTRANCE' || z.zoneType === 'EXIT' || z.zoneType === 'EMERGENCY_EXIT') {
      const gateColor = z.zoneType === 'ENTRANCE' ? 0x2ea043 : 0x39c5cf;
      const postGeo = new THREE.BoxGeometry(0.6, 3.2, 0.6);
      const postMat = new THREE.MeshStandardMaterial({ color: gateColor, roughness: 0.6 });
      this.venueGeometries.push(postGeo);
      this.venueMaterials.push(postMat);

      const leftPost = new THREE.Mesh(postGeo, postMat);
      leftPost.position.set(wx - 2.6, 1.6, wz);
      leftPost.castShadow = true;
      const rightPost = new THREE.Mesh(postGeo, postMat);
      rightPost.position.set(wx + 2.6, 1.6, wz);
      rightPost.castShadow = true;

      const beamGeo = new THREE.BoxGeometry(5.8, 0.5, 0.7);
      const beam = this.trackVenueMesh(beamGeo, postMat);
      beam.position.set(wx, 3.35, wz);
      beam.castShadow = true;

      this.zoneGroup.add(leftPost, rightPost, beam);
    } else if (z.zoneType === 'STAGE' || z.zoneType === 'ARENA' || z.zoneType === 'RELIGIOUS_CONGREGATION') {
      const stageGeo = new THREE.BoxGeometry(z.width * 0.7, 0.9, z.height * 0.45);
      const stageMat = new THREE.MeshStandardMaterial({ color: 0x233854, roughness: 0.75 });
      const stage = this.trackVenueMesh(stageGeo, stageMat);
      stage.position.set(wx, 0.55, wz - z.height * 0.18);
      stage.castShadow = true;
      stage.receiveShadow = true;
      this.zoneGroup.add(stage);
    } else if (z.zoneType === 'MEDICAL') {
      const boothGeo = new THREE.BoxGeometry(3.8, 2.4, 3.0);
      const boothMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.65 });
      const booth = this.trackVenueMesh(boothGeo, boothMat);
      booth.position.set(wx, 1.3, wz);
      booth.castShadow = true;

      const crossMat = new THREE.MeshStandardMaterial({ color: 0xf85149, roughness: 0.5 });
      const c1 = this.trackVenueMesh(new THREE.BoxGeometry(1.6, 0.25, 0.45), crossMat);
      c1.position.set(wx, 2.6, wz);
      const c2 = this.trackVenueMesh(new THREE.BoxGeometry(0.45, 0.25, 1.6), crossMat);
      c2.position.set(wx, 2.6, wz);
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
          ? 0x7f1d1d
          : status === 'CONGESTED'
            ? 0x9a4a12
            : status === 'EMERGENCY_ONLY'
              ? 0x164e54
              : 0x1b2636;
      const roadGeo = new THREE.BoxGeometry(length, 0.08, status === 'CONGESTED' ? 2.6 : 2.2);
      const roadMat = new THREE.MeshStandardMaterial({
        color: roadColor,
        roughness: 0.85,
      });
      const road = this.trackVenueMesh(roadGeo, roadMat);
      road.position.set((p1.x + p2.x) / 2, 0.05, (p1.z + p2.z) / 2);
      road.rotation.y = -Math.atan2(dz, dx);
      road.receiveShadow = true;
      this.pathwayGroup.add(road);

      if (p.blocked || status === 'BLOCKED') {
        const barrierGeo = new THREE.BoxGeometry(1.0, 1.2, 2.6);
        const barrierMat = new THREE.MeshStandardMaterial({ color: 0xf85149, roughness: 0.6 });
        const barrier = this.trackVenueMesh(barrierGeo, barrierMat);
        barrier.position.set((p1.x + p2.x) / 2, 0.65, (p1.z + p2.z) / 2);
        barrier.rotation.y = -Math.atan2(dz, dx);
        barrier.castShadow = true;
        this.pathwayGroup.add(barrier);
      }
    }
  }

  private updateHeatmapOverlay3D(state: NormalizedSimulationState): void {
    this.clearHeatmapResources();
    const showHeatmap = Boolean(this.options.showHeatmap);
    const elevT = state.thresholds?.elevated_ratio ?? 0.4;
    const highT = state.thresholds?.high_ratio ?? 0.75;
    const critT = state.thresholds?.critical_ratio ?? 0.95;

    for (const z of state.zones) {
      const entry = this.zonePadMaterials.get(z.id);
      if (!entry) continue;
      if (z.hazardous) {
        entry.mat.color.setHex(0x991b1b);
      } else if (showHeatmap && z.status !== 'CLOSED') {
        if (z.occupancyRatio >= critT) entry.mat.color.setHex(0xb91c1c);
        else if (z.occupancyRatio >= highT) entry.mat.color.setHex(0xc2410c);
        else if (z.occupancyRatio >= elevT) entry.mat.color.setHex(0xa16207);
        else entry.mat.color.setHex(0x166534);
      } else {
        entry.mat.color.setHex(getZonePadColor(entry.zoneType, z.status));
      }
    }

    if (!this.heatmapGroup || !showHeatmap || !state.densityGrid) return;
    for (const cell of state.densityGrid) {
      const wp = toThreeWorldPosition(cell.x, cell.y, state.worldBounds);
      const cellGeo = new THREE.BoxGeometry(cell.width_m * 0.88, 0.04, cell.height_m * 0.88);
      const colorHex =
        cell.level === 'CRITICAL'
          ? 0xf85149
          : cell.level === 'HIGH'
            ? 0xf0883e
            : cell.level === 'ELEVATED'
              ? 0xe3b341
              : 0x2ea043;
      const cellMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: Math.min(0.45, 0.14 + cell.intensity * 0.32),
        depthWrite: false,
      });
      this.heatmapGeometries.push(cellGeo);
      this.heatmapMaterials.push(cellMat);
      const tile = new THREE.Mesh(cellGeo, cellMat);
      tile.position.set(wp.x, 0.03, wp.z);
      this.heatmapGroup.add(tile);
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
    // GTA-inspired overhead isometric camera angle.
    this.camera.position.set(-span * 0.22, span * 0.85, span * 0.72);
    this.controls.update();
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      this.renderFrame(nowMs);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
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

    this.headMesh.count = count;
    this.torsoMesh.count = count;
    this.leftArmMesh.count = count;
    this.rightArmMesh.count = count;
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

      // Torso
      dummy.position.set(worldPos.x, 1.15 * s + bob, worldPos.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.torsoMesh.setMatrixAt(i, dummy.matrix);
      this.tmpColor.setHex(getStateShirtColor(a.id, a.state));
      this.torsoMesh.setColorAt(i, this.tmpColor);

      // Head
      dummy.position.set(worldPos.x, 1.78 * s + bob, worldPos.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.headMesh.setMatrixAt(i, dummy.matrix);
      this.tmpColor.setHex(SKIN_TONES[Math.abs(a.id) % SKIN_TONES.length]);
      this.headMesh.setColorAt(i, this.tmpColor);

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const sideOffset = 0.42 * s;
      const hipOffset = 0.16 * s;

      // Left & Right Arms (swing opposite to legs)
      dummy.position.set(
        worldPos.x - cosY * sideOffset,
        1.48 * s + bob,
        worldPos.z + sinY * sideOffset,
      );
      dummy.rotation.set(-swing * 0.85, yaw, 0, 'YXZ');
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.leftArmMesh.setMatrixAt(i, dummy.matrix);
      this.tmpColor.setHex(getStateShirtColor(a.id, a.state));
      this.leftArmMesh.setColorAt(i, this.tmpColor);

      dummy.position.set(
        worldPos.x + cosY * sideOffset,
        1.48 * s + bob,
        worldPos.z - sinY * sideOffset,
      );
      dummy.rotation.set(swing * 0.85, yaw, 0, 'YXZ');
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.rightArmMesh.setMatrixAt(i, dummy.matrix);
      this.rightArmMesh.setColorAt(i, this.tmpColor);

      // Left & Right Legs
      dummy.position.set(
        worldPos.x - cosY * hipOffset,
        0.76 * s + bob,
        worldPos.z + sinY * hipOffset,
      );
      dummy.rotation.set(swing, yaw, 0, 'YXZ');
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.leftLegMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(
        worldPos.x + cosY * hipOffset,
        0.76 * s + bob,
        worldPos.z - sinY * hipOffset,
      );
      dummy.rotation.set(-swing, yaw, 0, 'YXZ');
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.rightLegMesh.setMatrixAt(i, dummy.matrix);
    }

    this.headMesh.instanceMatrix.needsUpdate = true;
    this.torsoMesh.instanceMatrix.needsUpdate = true;
    this.leftArmMesh.instanceMatrix.needsUpdate = true;
    this.rightArmMesh.instanceMatrix.needsUpdate = true;
    this.leftLegMesh.instanceMatrix.needsUpdate = true;
    this.rightLegMesh.instanceMatrix.needsUpdate = true;
    if (this.torsoMesh.instanceColor) this.torsoMesh.instanceColor.needsUpdate = true;
    if (this.headMesh.instanceColor) this.headMesh.instanceColor.needsUpdate = true;
    if (this.leftArmMesh.instanceColor) this.leftArmMesh.instanceColor.needsUpdate = true;
    if (this.rightArmMesh.instanceColor) this.rightArmMesh.instanceColor.needsUpdate = true;
  }

  private updateLabelProjections(state: NormalizedSimulationState): void {
    if (!this.camera || !this.labelsLayer) return;

    for (const z of state.zones) {
      const el = this.labelElements.get(z.id);
      if (!el) continue;
      const wp = toThreeWorldPosition(z.x, z.y, state.worldBounds);
      this.projVec.set(wp.x, 3.8, wp.z).project(this.camera);

      if (this.projVec.z > 1 || this.projVec.z < -1) {
        el.style.display = 'none';
        continue;
      }

      const sx = (this.projVec.x * 0.5 + 0.5) * this.width;
      const sy = (-this.projVec.y * 0.5 + 0.5) * this.height;
      if (sx < -40 || sx > this.width + 40 || sy < -20 || sy > this.height + 20) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = 'block';
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
    }
  }
}
