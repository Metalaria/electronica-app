// The 3D board's FR-4 core (split out of escena3d.ts in 2.3, no change): the holes through it, its walls along the
// outline and around every hole, the outline as a shape and the UVs of the faces over the board.

import { BufferAttribute, BufferGeometry, Shape } from 'three';
import type { MarcoPlaca } from './escena3d-tipos';

/** How far (mm) the core's walls stop short of the faces (escena3d.ts uses it for the core's top and bottom too). */
export const EPS = 0.035;

/** Holes through the core (plated barrels and unplated drills): centre and radius in board millimetres. */
export function taladrosNucleo(e: MarcoPlaca): [number, number, number][] {
  const r: [number, number, number][] = [];
  for (const [x, y, w, h] of e.g.barriles) r.push([...e.p(x, y), Math.max(w, h) / 200]);
  for (const p of e.d.pads) if (p[11] & 8 && p[9] > 0) r.push([...e.p(p[3], p[4]), p[9] / 200]);
  return r;
}

/** The core's walls: one band of quads along the outline and around every hole (no caps, no triangulation). */
export function paredesNucleo(e: MarcoPlaca): BufferGeometry {
  const z0 = -e.t + EPS;
  const z1 = -EPS;
  const lazos: number[][] = [];
  const pts = e.g.contornoPts;
  const contorno: number[] = [];
  for (let i = 0; i < pts.length; i += 2) contorno.push(...e.p(pts[i]!, pts[i + 1]!));
  lazos.push(contorno);
  for (const [x, y, r] of taladrosNucleo(e)) {
    const n = r > 1 ? 20 : 10;
    const l: number[] = [];
    for (let k = 0; k < n; k++) l.push(x + r * Math.cos((2 * Math.PI * k) / n), y + r * Math.sin((2 * Math.PI * k) / n));
    lazos.push(l);
  }
  let quads = 0;
  for (const l of lazos) quads += l.length / 2;
  const pos = new Float32Array(quads * 18);
  const nor = new Float32Array(quads * 18);
  let o = 0;
  for (const l of lazos) {
    const n = l.length / 2;
    for (let i = 0; i < n; i++) {
      const ax = l[2 * i]!;
      const ay = l[2 * i + 1]!;
      const bx = l[(2 * i + 2) % l.length]!;
      const by = l[(2 * i + 3) % l.length]!;
      // horizontal normal (its sign does not matter: the walls are drawn double-sided)
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const nx = (by - ay) / len;
      const ny = -(bx - ax) / len;
      for (const [x, y, z] of [[ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z0], [bx, by, z1], [ax, ay, z1]] as const) {
        pos[o] = x;
        pos[o + 1] = y;
        pos[o + 2] = z;
        nor[o] = nx;
        nor[o + 1] = ny;
        nor[o + 2] = 0;
        o += 3;
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('normal', new BufferAttribute(nor, 3));
  return geo;
}

/** The board's outline (the holes are cut by the faces' alpha and drawn by the core's walls). */
export function formaContorno(e: MarcoPlaca): Shape {
  const pts = e.g.contornoPts;
  const s = new Shape();
  for (let i = 0; i < pts.length; i += 2) {
    const [x, y] = e.p(pts[i]!, pts[i + 1]!);
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  return s;
}

/** The faces' UVs: the board's whole outline mapped onto the texture. */
export function uvPlaca(e: MarcoPlaca, geo: BufferGeometry): void {
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[2 * i] = (pos.getX(i) + e.W / 2) / e.W;
    uv[2 * i + 1] = (pos.getY(i) + e.H / 2) / e.H;
  }
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
}
