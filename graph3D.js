import * as THREE from 'three';

const N = 48;   // grid segments per side
const S = 6;    // footprint size in world units
const H = 2.2;  // max plotted height

/** Floating surface z = f(x, y), x,y in [-5, 5]. Smoothly morphs between functions. */
export class Graph3D {
  constructor(parent) {
    const n = (N + 1) ** 2;
    this.n = n; this.busy = false;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    this.ty = new Float32Array(n);      this.tc = new Float32Array(n * 3);
    const idx = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i;
      this.pos[k * 3] = (i / N - 0.5) * S;
      this.pos[k * 3 + 2] = (j / N - 0.5) * S;
      if (i < N && j < N) idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2);
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo.setIndex(idx);

    this.surface = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({
      vertexColors: true, side: THREE.DoubleSide, roughness: 0.35, metalness: 0.1 }));
    this.wire = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({
      wireframe: true, color: 0xffffff, transparent: true, opacity: 0.1 }));
    this.surface.frustumCulled = this.wire.frustumCulled = false; // heights change after bounds are computed
    this.grid = new THREE.GridHelper(S, 12, 0x2f8fb0, 0x16384a);
    this.grid.position.y = -H - 0.1;

    this.group = new THREE.Group();
    this.group.add(this.surface, this.wire, this.grid);
    parent.add(this.group);
  }

  /** f(x, y) -> number. Throws if f throws (caller ignores half-typed input). */
  setFunction(f) {
    const z = new Float32Array(this.n);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      z[j * (N + 1) + i] = f((i / N - 0.5) * 10, (j / N - 0.5) * 10);
    }
    // robust scale (95th percentile) so singularities such as 1/x don't flatten everything
    const a = [...z].filter(Number.isFinite).map(Math.abs).sort((p, q) => p - q);
    const s = Math.max(a[Math.floor(a.length * 0.95)] || 1, 1e-9);
    const c = new THREE.Color();
    for (let k = 0; k < this.n; k++) {
      const ok = Number.isFinite(z[k]);
      const h = ok ? Math.max(-1.2, Math.min(1.2, z[k] / s)) / 1.2 : 0; // -1..1
      this.ty[k] = h * H;
      c.setHSL(0.68 * (1 - (h + 1) / 2), ok ? 0.9 : 0, ok ? 0.5 : 0.25); // blue (low) -> red (high)
      this.tc[k * 3] = c.r; this.tc[k * 3 + 1] = c.g; this.tc[k * 3 + 2] = c.b;
    }
    this.busy = true;
  }

  update(dt) {
    if (!this.busy) return;
    const a = 1 - Math.exp(-7 * dt);
    let d = 0;
    for (let k = 0; k < this.n; k++) {
      const dy = this.ty[k] - this.pos[k * 3 + 1];
      this.pos[k * 3 + 1] += dy * a; d += Math.abs(dy);
    }
    for (let k = 0; k < this.col.length; k++) this.col[k] += (this.tc[k] - this.col[k]) * a;
    if (d / this.n < 0.002) {
      for (let k = 0; k < this.n; k++) this.pos[k * 3 + 1] = this.ty[k];
      this.col.set(this.tc); this.busy = false;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.computeVertexNormals();
  }

  dispose() {
    this.group.removeFromParent();
    this.geo.dispose();
    this.surface.material.dispose(); this.wire.material.dispose();
    this.grid.geometry.dispose(); this.grid.material.dispose();
  }
}
