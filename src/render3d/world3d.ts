import {
  ACESFilmicToneMapping,
  CanvasTexture,
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PCFSoftShadowMap,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { HALF_W, worldToScreen } from '../engine/iso';
import { ResourceKind, inBounds } from '../engine/map';
import { hash2 } from '../engine/rng';
import type { EntityId, GameState } from '../engine/state';
import { eraStyle } from '../entities/eras';
import { KINDS, STRIKE, maxHpOf, type EntityKind } from '../entities/types';
import type { Camera } from '../render/camera';
import { drawFire, drawRemains, drawShots, drawVignette, type Remains, type Shot, type ShotStyle } from '../render/effects';
import { SoftFog } from '../render/fog';
import { bakeGround, drawWaterGlints, type Ground } from '../render/ground';
import { makeCanvas, tileFill, tileOutline, type Sprite } from '../render/sprites';
import { aimCamera, makeCamera, project } from './camera3d';
import { buildingGeometry } from './buildings3d';
import { MAT } from './kit';
import { Nature } from './nature';
import { AIR_ALT, makeRig, rigKey, type Anim3, type Rig, type Tool3 } from './units3d';

type Interp = { prev: Map<EntityId, { x: number; y: number }>; alpha: number };
type OverlayState = {
  box: { x0: number; y0: number; x1: number; y1: number } | null;
  marker: { x: number; y: number; age: number } | null;
  ghost?: { kind: EntityKind; x: number; y: number; valid: boolean; player: number } | null;
};
type Vis = { fog: Uint8Array | null; canSee: (id: EntityId) => boolean };

interface Ent {
  key: string;
  obj: Group;
  rig?: Rig;
  building: boolean;
  yaw: number;
  ring: Mesh;
  x: number;
  z: number;
}

interface Dying {
  obj: Group;
  t0: number;
  building: boolean;
  spin: number;
}

const RING_GEO = new RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
const RING_MAT = new MeshBasicMaterial({ color: '#f5e7a1', transparent: true, opacity: 0.9, depthWrite: false });
const GHOST_MAT = new MeshStandardMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.5, depthWrite: false });
const EMPTY: Sprite = { canvas: makeCanvas(1, 1)[0], ax: 0, ay: 0 };
const CARRY_COL: Record<string, string> = { wood: '#8a5a2a', food: '#d43a52', gold: '#f2c94c', stone: '#a0a0a0' };

/**
 * Real-time 3D renderer (three.js). Low-poly, flat-shaded models lit by a
 * low sun with soft shadows, seen through an orthographic camera that
 * reproduces the 2D isometric projection exactly, so the camera, picking,
 * minimap and all screen-space overlays line up without changes.
 *
 * Two stacked canvases: WebGL below for the world, a transparent 2D canvas
 * on top for fog, health bars, projectiles, fires and the drag box.
 * Reads GameState, never writes it.
 */
export class Renderer3D {
  private gl: WebGLRenderer;
  private scene = new Scene();
  private camera = makeCamera();
  private sun = new DirectionalLight('#fff0d8', 2.6);
  private ctx: CanvasRenderingContext2D;
  private ground: Ground | null = null;
  private groundMesh: Mesh | null = null;
  private glints: Ground | null = null;
  private nature: Nature | null = null;
  private seed = -1;
  private ents = new Map<EntityId, Ent>();
  private dying: Dying[] = [];
  private rubble: Remains[] = [];
  private ghost: { key: string; mesh: Mesh } | null = null;
  private fog = new SoftFog();
  private time = 0;
  private okTile = tileFill('rgba(90,220,90,0.35)');
  private badTile = tileFill('rgba(230,60,50,0.4)');
  private hoverCursor = tileOutline('rgba(255,240,180,0.9)');

  constructor(glCanvas: HTMLCanvasElement, private overlay: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.outputColorSpace = SRGBColorSpace;
    this.gl.toneMapping = ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.05;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFSoftShadowMap;
    this.gl.setClearColor('#0d0b08');
    this.ctx = overlay.getContext('2d')!;

    this.scene.background = new Color('#0d0b08');
    this.scene.add(new HemisphereLight('#d8e8ff', '#4a3c28', 1.25));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);
    // Haze only beyond the map edge (it is very sparse at play distance).
    this.scene.fog = new FogExp2('#0d0b08', 0.0012);
  }

  resize(cam: Camera): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.overlay.clientWidth;
    const h = this.overlay.clientHeight;
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(w, h, false);
    this.overlay.width = Math.round(w * dpr);
    this.overlay.height = Math.round(h * dpr);
    cam.viewW = w;
    cam.viewH = h;
  }

  private setup(s: GameState): void {
    this.seed = s.seed;
    const m = s.map;
    this.ground = bakeGround(m, s.seed, true);
    this.glints = { canvas: this.ground.canvas, offsetX: 0, water: this.ground.water };
    const tex = new CanvasTexture(this.ground.canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearMipmapLinearFilter;
    tex.anisotropy = this.gl.capabilities.getMaxAnisotropy();
    const geo = new PlaneGeometry(m.width, m.height).rotateX(-Math.PI / 2);
    const mat = new MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 });
    if (this.groundMesh) this.scene.remove(this.groundMesh);
    this.groundMesh = new Mesh(geo, mat);
    this.groundMesh.position.set(m.width / 2, 0, m.height / 2);
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);
    if (this.nature) this.scene.remove(this.nature.root);
    this.nature = new Nature(m, s.seed);
    this.scene.add(this.nature.root);
    for (const e of this.ents.values()) this.scene.remove(e.obj);
    this.ents.clear();
  }

  private makeEnt(key: string, building: boolean, inner: Object3D, rig: Rig | undefined, ringR: number): Ent {
    const obj = new Group();
    obj.add(inner);
    const ring = new Mesh(RING_GEO, RING_MAT);
    ring.scale.setScalar(ringR);
    ring.position.y = 0.02;
    ring.renderOrder = 2;
    ring.visible = false;
    obj.add(ring);
    this.scene.add(obj);
    return { key, obj, rig, building, yaw: 0, ring, x: 0, z: 0 };
  }

  render(
    s: GameState,
    cam: Camera,
    dtMs: number,
    hover: { x: number; y: number } | null,
    selected: Set<EntityId>,
    interp: Interp,
    overlay: OverlayState,
    vis: Vis,
  ): void {
    this.time += dtMs;
    const t = this.time / 1000;
    if (this.seed !== s.seed || !this.groundMesh) this.setup(s);
    this.nature!.update();

    const shots: Shot[] = [];
    const fires: Array<[number, number, number, number, number]> = [];
    const bars: Array<{ x: number; y: number; w: number; hp: number; carry?: string }> = [];
    const alive = new Set<EntityId>();

    for (const id of s.entities) {
      if (!vis.canSee(id)) continue;
      alive.add(id);
      const kind = s.c.kind[id];
      const def = KINDS[kind];
      const pos = s.c.position[id];
      const owner = s.players[s.c.owner[id]];
      const era = owner.era;
      const cb = s.c.combat[id];
      const hpRatio = s.c.health[id] / maxHpOf(kind, era, owner.faction);
      const sel = selected.has(id);

      // Projectiles leave from the shooter (2D overlay, same timings as before).
      if (cb && (def.attack!.range >= 2 || def.heal)) {
        const age = s.tick - cb.lastShot + interp.alpha;
        const dur = kind === 'siege' ? 12 : era >= 4 && kind !== 'capital' ? 3 : 6;
        if (age >= 0 && age < dur) {
          const sx = def.isBuilding ? pos.x + def.size / 2 : pos.x;
          const sy = def.isBuilding ? pos.y + def.size / 2 : pos.y;
          const style: ShotStyle = def.heal ? 'heal'
            : kind === 'siege' ? (era <= 3 ? 'stone' : era >= 6 ? 'rocket' : 'shell')
            : kind === 'tank' ? (era >= 7 ? 'beam' : 'shell')
            : kind === 'aircraft' ? (era >= 7 ? 'beam' : 'bullet')
            : kind === 'ranged' && era === 0 ? 'stone'
            : kind === 'ranged' && era === 6 ? 'rocket'
            : era >= 4 && kind !== 'capital' ? (era >= 7 ? 'beam' : 'bullet') : 'arrow';
          const alt = def.flying ? AIR_ALT * 39 : def.isBuilding ? 30 : 14;
          shots.push({ x0: sx, y0: sy, x1: cb.shotX, y1: cb.shotY, t: age / dur, style, alt });
        }
      }

      if (def.isBuilding) {
        const style = eraStyle(era);
        const key = `b|${kind}|${style}|${owner.color}`;
        let e = this.ents.get(id);
        if (!e || e.key !== key) {
          if (e) this.scene.remove(e.obj);
          const mesh = new Mesh(buildingGeometry(kind, style, owner.color), MAT);
          mesh.castShadow = kind !== 'farm';
          mesh.receiveShadow = true;
          e = this.makeEnt(key, true, mesh, undefined, def.size * 0.72);
          this.ents.set(id, e);
        }
        const cx = pos.x + def.size / 2;
        const cz = pos.y + def.size / 2;
        e.x = cx;
        e.z = cz;
        e.obj.position.set(cx, 0, cz);
        const cons = s.c.construction[id];
        const inner = e.obj.children[0];
        inner.scale.y = cons !== undefined ? 0.12 + 0.88 * cons : 1;
        e.ring.visible = sel;
        if (cons === undefined && hpRatio < 0.6 && kind !== 'farm') fires.push([pos.x, pos.y, def.size, hpRatio, id]);
        if (sel || hpRatio < 1) {
          const top = project(cx, kind === 'farm' ? 0.2 : 1.1, cz);
          bars.push({ x: top.x, y: top.y - 10 - def.size * 8, w: Math.min(60, def.size * 16), hp: hpRatio });
        }
        continue;
      }

      // Units.
      const look = { kind, era, faction: owner.faction, team: owner.color };
      const key = `u|${rigKey(look)}`;
      let e = this.ents.get(id);
      if (!e || e.key !== key) {
        const yaw = e?.yaw ?? hash2(id, 1, 9) * Math.PI * 2;
        if (e) this.scene.remove(e.obj);
        const rig = makeRig(look);
        const big = kind === 'tank' || kind === 'siege' || kind === 'cavalry';
        e = this.makeEnt(key, false, rig.root, rig, big ? 0.42 : 0.28);
        e.yaw = yaw;
        this.ents.set(id, e);
      }
      const pr = interp.prev.get(id);
      const ix = pr ? pr.x + (pos.x - pr.x) * interp.alpha : pos.x;
      const iz = pr ? pr.y + (pos.y - pr.y) * interp.alpha : pos.y;
      e.x = ix;
      e.z = iz;
      e.obj.position.set(ix, 0, iz);

      // Animation and facing come from the sim state each frame.
      const w = s.c.worker[id];
      const moving = !!pr && (Math.abs(pos.x - pr.x) > 1e-4 || Math.abs(pos.y - pr.y) > 1e-4);
      const since = cb ? s.tick - cb.lastShot : 1e9;
      let anim: Anim3 = 'idle';
      let face: [number, number] | null = null;
      if (cb && since >= 0 && since < 9 && (cb.shotX || cb.shotY)) {
        anim = 'attack';
        face = [cb.shotX, cb.shotY];
      } else if (moving) {
        anim = 'walk';
        face = [pos.x + (pos.x - pr!.x) * 10, pos.y + (pos.y - pr!.y) * 10];
      } else if (w && w.phase === 'work' && w.task !== 'idle') {
        anim = 'work';
        if (w.task === 'gather') face = [w.resX + 0.5, w.resY + 0.5];
        else if (s.c.position[w.buildId]) {
          const bp = s.c.position[w.buildId];
          const bs = KINDS[s.c.kind[w.buildId]]?.size ?? 1;
          face = [bp.x + bs / 2, bp.y + bs / 2];
        }
      }
      if (face) {
        const dx = face[0] - pos.x;
        const dz = face[1] - pos.y;
        if (dx * dx + dz * dz > 1e-4) {
          const want = Math.atan2(-dz, dx);
          let d = want - e.yaw;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          e.yaw += d * Math.min(1, dtMs / 90);
        }
      }
      e.rig!.body.rotation.y = e.yaw;
      let tool: Tool3 = 'none';
      if (w) {
        if (w.task === 'build') tool = 'hammer';
        else if (w.task === 'gather' && w.phase !== 'toDrop') {
          const rk = w.resKind as ResourceKind;
          tool = rk === ResourceKind.Tree ? 'axe' : rk === ResourceKind.Gold || rk === ResourceKind.Stone ? 'pick' : 'basket';
        }
      }
      // Each unit gets its own phase so a crowd does not move in lockstep.
      e.rig!.update(anim, t + hash2(id, 2, 3) * 3, tool, dtMs);
      e.ring.visible = sel;
      const carry = w && w.carry > 0 && w.carryKind ? CARRY_COL[w.carryKind] : undefined;
      if (sel || hpRatio < 1 || carry) {
        const top = project(ix, e.rig!.height + 0.12, iz);
        const big = kind === 'tank' || kind === 'siege' || kind === 'cavalry';
        bars.push({ x: top.x, y: top.y - 4, w: big ? 22 : 16, hp: sel || hpRatio < 1 ? hpRatio : -1, carry });
      }
    }

    // Anything that vanished this frame dies: units topple and sink, buildings collapse.
    for (const [id, e] of this.ents) {
      if (alive.has(id)) continue;
      this.ents.delete(id);
      if (s.c.kind[id] !== undefined) {
        // Still alive, just hidden by fog.
        this.scene.remove(e.obj);
        continue;
      }
      e.ring.visible = false;
      this.dying.push({ obj: e.obj, t0: this.time, building: e.building, spin: hash2(id, 4, 4) > 0.5 ? 1 : -1 });
      if (e.building) {
        const size = Math.round(e.ring.scale.x / 0.72);
        this.rubble.push({ x: e.x - size / 2, y: e.z - size / 2, t0: this.time, building: true, size, sprite: EMPTY });
      }
    }
    this.dying = this.dying.filter((d) => {
      const age = (this.time - d.t0) / 1000;
      if (age > 2.4) {
        this.scene.remove(d.obj);
        return false;
      }
      const inner = d.obj.children[0];
      if (d.building) {
        const k = Math.min(1, age / 1.6);
        inner.scale.y = Math.max(0.02, 1 - k * k);
        inner.rotation.z = 0.06 * d.spin * k;
        inner.position.x = Math.sin(age * 40) * 0.03 * (1 - k);
      } else {
        const fall = Math.min(1, age / 0.45);
        inner.rotation.x = d.spin * (Math.PI / 2) * fall * fall;
        inner.position.y = -Math.max(0, age - 1.2) * 0.35;
      }
      return true;
    });

    // Placement ghost.
    if (overlay.ghost) {
      const g = overlay.ghost;
      const owner = s.players[g.player];
      const style = eraStyle(owner.era);
      const key = `${g.kind}|${style}|${owner.color}`;
      if (!this.ghost || this.ghost.key !== key) {
        if (this.ghost) this.scene.remove(this.ghost.mesh);
        this.ghost = { key, mesh: new Mesh(buildingGeometry(g.kind, style, owner.color), GHOST_MAT) };
        this.ghost.mesh.renderOrder = 3;
        this.scene.add(this.ghost.mesh);
      }
      const size = KINDS[g.kind].size;
      this.ghost.mesh.position.set(g.x + size / 2, 0, g.y + size / 2);
      this.ghost.mesh.visible = true;
    } else if (this.ghost) this.ghost.mesh.visible = false;

    // Camera and the sun's shadow frustum follow the view.
    const target = aimCamera(this.camera, cam.x, cam.y, cam.zoom, cam.viewW, cam.viewH);
    const reach = Math.max(cam.viewW, cam.viewH) / (cam.zoom * 45) * 0.75 + 4;
    const sh = this.sun.shadow.camera;
    sh.left = -reach;
    sh.right = reach;
    sh.top = reach;
    sh.bottom = -reach;
    sh.near = 1;
    sh.far = 120;
    sh.updateProjectionMatrix();
    // Snap to shadow texels so edges do not crawl while scrolling.
    const texel = (2 * reach) / 2048;
    const tgt = new Vector3(Math.round(target.x / texel) * texel, 0, Math.round(target.z / texel) * texel);
    this.sun.target.position.copy(tgt);
    this.sun.position.copy(tgt).add(new Vector3(-34, 46, -10));
    this.sun.target.updateMatrixWorld();
    this.gl.render(this.scene, this.camera);

    this.drawOverlay(s, cam, hover, overlay, vis, shots, fires, bars, interp.alpha);
  }

  /** Screen-space layer: fog, glints, markers, bars, projectiles, fires, strikes, drag box. */
  private drawOverlay(
    s: GameState,
    cam: Camera,
    hover: { x: number; y: number } | null,
    overlay: OverlayState,
    vis: Vis,
    shots: Shot[],
    fires: Array<[number, number, number, number, number]>,
    bars: Array<{ x: number; y: number; w: number; hp: number; carry?: string }>,
    alpha: number,
  ): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    const z = cam.zoom * dpr;
    ctx.setTransform(z, 0, 0, z, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const left = cam.x - cam.viewW / 2 / cam.zoom;
    const top = cam.y - cam.viewH / 2 / cam.zoom;
    const bw = cam.viewW / cam.zoom + 2;
    const bh = cam.viewH / cam.zoom + 2;
    const b = ctx;
    const m = s.map;

    drawWaterGlints(b, this.glints!, this.time, left, top, bw, bh);

    if (overlay.marker && overlay.marker.age < 600) {
      const mk = worldToScreen(overlay.marker.x, overlay.marker.y);
      const k = 1 - overlay.marker.age / 600;
      b.strokeStyle = `rgba(120,255,120,${k})`;
      b.lineWidth = 1;
      b.beginPath();
      const r = 4 + 8 * k;
      b.moveTo(mk.x - left, mk.y - top - r / 2);
      b.lineTo(mk.x - left + r, mk.y - top);
      b.lineTo(mk.x - left, mk.y - top + r / 2);
      b.lineTo(mk.x - left - r, mk.y - top);
      b.closePath();
      b.stroke();
    }
    if (hover && inBounds(m, hover.x, hover.y) && !overlay.ghost) {
      const p = worldToScreen(hover.x, hover.y);
      b.globalAlpha = 0.7;
      b.drawImage(this.hoverCursor, p.x - HALF_W - left, p.y - top);
      b.globalAlpha = 1;
    }

    this.rubble = drawRemains(b, this.rubble, this.time, left, top);
    for (const [fx, fy, fs, fhp, fid] of fires) drawFire(b, fx, fy, fs, fhp, fid, this.time, left, top);
    drawShots(b, shots, left, top);

    if (vis.fog) {
      this.fog.update(m, vis.fog, this.time);
      this.fog.draw(b, left, top, bw, bh);
    }

    for (const d of bars) {
      const bx = Math.round(d.x - left - d.w / 2);
      const by = Math.round(d.y - top);
      if (d.hp >= 0) {
        b.fillStyle = '#1a0806';
        b.fillRect(bx - 1, by - 1, d.w + 2, 4);
        b.fillStyle = d.hp > 0.5 ? '#5ad040' : d.hp > 0.25 ? '#e0c030' : '#e04030';
        b.fillRect(bx, by, Math.max(1, Math.round(d.w * d.hp)), 2);
      }
      if (d.carry) {
        b.fillStyle = '#1a1410';
        b.fillRect(bx + d.w + 2, by - 2, 5, 5);
        b.fillStyle = d.carry;
        b.fillRect(bx + d.w + 3, by - 1, 3, 3);
      }
    }

    const R = STRIKE.radius;
    for (const k of s.strikes) {
      const c = worldToScreen(k.x, k.y);
      const pulse = 0.5 + 0.5 * Math.sin(this.time / 90);
      b.strokeStyle = `rgba(255,60,40,${0.5 + 0.5 * pulse})`;
      b.lineWidth = 1;
      b.beginPath();
      b.ellipse(c.x - left, c.y - top, R * HALF_W, (R * HALF_W) / 2, 0, 0, Math.PI * 2);
      b.stroke();
      b.beginPath();
      b.moveTo(c.x - left - 6, c.y - top);
      b.lineTo(c.x - left + 6, c.y - top);
      b.moveTo(c.x - left, c.y - top - 3);
      b.lineTo(c.x - left, c.y - top + 3);
      b.stroke();
    }
    for (const k of s.blasts) {
      const tt = Math.min(1, (s.tick - k.impact + alpha) / 60);
      const c = worldToScreen(k.x, k.y);
      const cx = c.x - left;
      const cy = c.y - top;
      const rr = R * HALF_W * (0.3 + 1.2 * tt);
      b.fillStyle = `rgba(255,${Math.round(220 - 160 * tt)},60,${0.85 * (1 - tt)})`;
      b.beginPath();
      b.ellipse(cx, cy, rr, rr / 2, 0, 0, Math.PI * 2);
      b.fill();
      const h = 70 * Math.min(1, tt * 3);
      b.fillStyle = `rgba(90,80,70,${0.8 * (1 - tt)})`;
      b.fillRect(cx - 6, cy - h, 12, h);
      b.beginPath();
      b.ellipse(cx, cy - h, 22 * (0.5 + tt), 12 * (0.5 + tt), 0, 0, Math.PI * 2);
      b.fill();
      b.fillStyle = `rgba(255,240,180,${1 - tt})`;
      b.beginPath();
      b.ellipse(cx, cy - 4, 10 * (1 - tt) + 2, 5 * (1 - tt) + 1, 0, 0, Math.PI * 2);
      b.fill();
    }

    if (overlay.ghost) {
      const g = overlay.ghost;
      const size = KINDS[g.kind].size;
      for (let ty = g.y; ty < g.y + size; ty++) {
        for (let tx = g.x; tx < g.x + size; tx++) {
          const p = worldToScreen(tx, ty);
          b.drawImage(g.valid ? this.okTile : this.badTile, p.x - HALF_W - left, p.y - top);
        }
      }
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawVignette(ctx, this.overlay.width, this.overlay.height);
    if (overlay.box) {
      const { x0, y0, x1, y1 } = overlay.box;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(255,245,200,0.08)';
      ctx.strokeStyle = '#f5e7a1';
      ctx.lineWidth = 1;
      const x = Math.min(x0, x1) + 0.5;
      const y = Math.min(y0, y1) + 0.5;
      ctx.fillRect(x, y, Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.strokeRect(x, y, Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
}
