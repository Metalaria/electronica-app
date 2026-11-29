// The parts of the 3D board (split out of escena3d.ts in 2.3, no change): templates of equal parts, placing a
// footprint's part (library model or simple body) on its pads, the checks of the parts' review and the merge of
// all the copies into one mesh per material.

import { Box3, BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix3, Matrix4, Mesh, MeshStandardMaterial, Object3D, Vector3, type Material } from 'three';
import { PAD_NPTH, PAD_PTH, type DatosPlaca, type Huella } from './datos';
import { claveBiblioteca, CON_MARCADO_FIJO, cuerpoSimple, giroModelo, marcadoCoincide, type cargarBiblioteca } from './modelos3d';
import type { MarcoPlaca, RevisionPiezas } from './escena3d-tipos';

/** A lead this far (mm) beyond its footprint pad means the model does not fit the footprint. */
export const TOLERANCIA_PATA = 0.5;
/** More vertices than this in one part's template is a broken model, not a component. */
export const MAX_VERTICES_PLANTILLA = 400_000;

export interface HuellaModelo {
  ancho: number;
  fondo: number;
  origenKicad: [number, number];
  pads?: { n: string; x: number; y: number }[];
}

/** A part built once: its triangles per material in the part's own axes (non-indexed), box and footprint. */
export interface Plantilla {
  piezas: { mat: Material; pos: Float32Array; nor: Float32Array; uv: Float32Array | null; n: number }[];
  caja: Box3;
  huella?: HuellaModelo;
}

/** Flattens a built part (meshes, instanced meshes, multi-material meshes) into a template. */
export function plantilla(o: Object3D, huella: HuellaModelo | undefined): Plantilla | null {
  o.updateMatrixWorld(true);
  const inv = new Matrix4().copy(o.matrixWorld).invert();
  const piezas: Plantilla['piezas'] = [];
  const tmp = new Matrix4();
  const rel = new Matrix4();
  const nm = new Matrix3();
  const v = new Vector3();
  const caja = new Box3();
  o.traverse((x) => {
    const me = x as Mesh;
    if (!me.isMesh || !me.visible) return;
    const geo = me.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) return;
    const nor = geo.getAttribute('normal') ?? (geo.computeVertexNormals(), geo.getAttribute('normal'));
    const uv = geo.getAttribute('uv');
    const idx = geo.index;
    const rangos: [Material, number, number][] = [];
    const total = idx ? idx.count : pos.count;
    if (Array.isArray(me.material)) {
      for (const g of geo.groups) {
        const m = me.material[g.materialIndex ?? 0];
        if (m) rangos.push([m, g.start, Math.min(g.count, total - g.start)]);
      }
    } else rangos.push([me.material, 0, total]);
    const im = (me as InstancedMesh).isInstancedMesh ? (me as InstancedMesh) : null;
    const n = im ? im.count : 1;
    for (let k = 0; k < n; k++) {
      rel.multiplyMatrices(inv, me.matrixWorld);
      if (im) {
        im.getMatrixAt(k, tmp);
        rel.multiply(tmp);
      }
      nm.getNormalMatrix(rel);
      for (const [mat, ini, cuenta] of rangos) {
        const P = new Float32Array(cuenta * 3);
        const N = new Float32Array(cuenta * 3);
        const U = uv ? new Float32Array(cuenta * 2) : null;
        for (let j = 0; j < cuenta; j++) {
          const i = idx ? idx.getX(ini + j) : ini + j;
          v.fromBufferAttribute(pos, i).applyMatrix4(rel);
          P[j * 3] = v.x;
          P[j * 3 + 1] = v.y;
          P[j * 3 + 2] = v.z;
          caja.expandByPoint(v);
          v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
          N[j * 3] = v.x;
          N[j * 3 + 1] = v.y;
          N[j * 3 + 2] = v.z;
          if (U && uv) {
            U[j * 2] = uv.getX(i);
            U[j * 2 + 1] = uv.getY(i);
          }
        }
        piezas.push({ mat, pos: P, nor: N, uv: U, n: cuenta });
      }
    }
  });
  // The template keeps the triangles; the part's own geometries (not shared through Recursos) can go.
  return piezas.length ? { piezas, caja, huella } : null;
}

/** Distinct pad numbers of a footprint (unnumbered pads, such as mounting holes, do not count). */
export function numerosPads(d: DatosPlaca, h: Huella): Set<string> {
  const r = new Set<string>();
  for (let i = h.pads[0]; i < h.pads[0] + h.pads[1]; i++) {
    const p = d.pads[i]!;
    if (p[1] !== '' && !(p[11] & PAD_NPTH)) r.add(p[1]);
  }
  return r;
}

/**
 * The footprint's pads in its own axes (mm, KiCad's: x right, y down; as the fab outline `m.caja`), with their size
 * along those axes and whether they are through-hole.
 */
export function padsLocales(d: DatosPlaca, h: Huella): { n: string; x: number; y: number; w: number; h: number; tht: boolean }[] {
  const an = (-h.a * Math.PI) / 180;
  const r: { n: string; x: number; y: number; w: number; h: number; tht: boolean }[] = [];
  for (let i = h.pads[0]; i < h.pads[0] + h.pads[1]; i++) {
    const p = d.pads[i]!;
    const dx = p[3] - h.x;
    const dy = p[4] - h.y;
    // pad angles are absolute: turned by a quarter in the footprint's axes, its size swaps
    const giro = Math.round((((p[7] - h.a) % 180) + 180) % 180);
    const [w, hh] = giro === 90 ? [p[6], p[5]] : [p[5], p[6]];
    r.push({ n: p[1], x: Math.round(dx * Math.cos(an) + dy * Math.sin(an)) / 100, y: Math.round(-dx * Math.sin(an) + dy * Math.cos(an)) / 100, w: w / 100, h: hh / 100, tht: !!(p[11] & PAD_PTH) });
  }
  return r;
}

/** The part of a footprint: its template (built once per model and parameters) and its board matrix. */
export function colocarPieza(
  e: MarcoPlaca,
  h: Huella,
  lib: Awaited<ReturnType<typeof cargarBiblioteca>>,
  rec: unknown,
  disp: Set<string>,
  plantillas: Map<string, Plantilla | null>,
  rev?: RevisionPiezas,
): { pl: Plantilla; m: Matrix4 } | null {
  const [X, Y] = e.p(h.x, h.y);
  const raiz = new Object3D();
  raiz.position.set(X, Y, h.lado === 'F' ? 0 : -e.t);
  // A bottom footprint is the library one mirrored (KiCad keeps its local y flipped and its angle as seen from
  // above): turned over about x, its model must turn by −a to land on its pads (0.8.2; before, the bottom
  // parts at 90° and 270° faced the other way and their pad 1 missed by 2·y).
  raiz.rotation.z = ((h.lado === 'B' ? -h.a : h.a) * Math.PI) / 180;
  if (h.lado === 'B') raiz.rotation.x = Math.PI;
  raiz.updateMatrix();
  const clave = lib ? claveBiblioteca(h) : null;
  if (lib && clave && (!disp.size || disp.has(clave.tipo))) {
    // Parts whose marking comes from the library's table also depend on the value printed.
    const k = `b|${clave.tipo}|${JSON.stringify(clave.p)}${CON_MARCADO_FIJO.has(clave.tipo) ? `|${h.v}` : ''}`;
    let pl = plantillas.get(k);
    if (pl === undefined) {
      pl = null;
      try {
        const m = lib.crearModelo(clave.tipo, clave.p, { recursos: rec, detalle: 'bajo', grosorPlaca: e.t });
        // never show someone else's marking (the library knows a fixed set of discrete parts)
        if (!CON_MARCADO_FIJO.has(clave.tipo) || marcadoCoincide(m.userData.marcado, h.v)) pl = plantilla(m, m.userData.huella as HuellaModelo | undefined);
      } catch {
        pl = null;
      }
      if (pl && !plantillaSana(pl, h, rev)) pl = null;
      plantillas.set(k, pl);
    }
    // a model with another number of leads than the footprint has pads is another package (0.9: the 3-lead
    // TO-220 on the Neo Geo's 5-lead LM2576T-5): a simple body instead
    const pinesModelo = pl?.huella?.pads?.length ? new Set(pl.huella.pads.map((p) => p.n)).size : 0;
    const pinesHuella = numerosPads(e.d, h).size;
    if (pl && pinesModelo && pinesModelo !== pinesHuella) {
      rev?.pinesDistintos.push(`${h.r} (modelo ${pinesModelo} patillas, huella ${pinesHuella} pads)`);
      pl = null;
    }
    if (pl) {
      const local = new Matrix4();
      const hu = pl.huella;
      // 0.10: a console part whose pads do not run along the footprint's x (`giro_k`): the model turned to them
      const giro = giroModelo(h);
      if (hu && giro != null) {
        const [a] = h.pads;
        const p1 = e.d.pads[a];
        const m1 = hu.pads?.find((p) => p.n === '1') ?? hu.pads?.[0];
        if (p1 && m1 && h.pads[1] > 0) {
          const an = (-h.a * Math.PI) / 180;
          const dx = p1[3] - h.x;
          const dy = p1[4] - h.y;
          const lx = (dx * Math.cos(an) + dy * Math.sin(an)) / 100;
          const ly = (-dx * Math.sin(an) + dy * Math.cos(an)) / 100;
          // pad 1 of the turned model on pad 1 of the footprint (model axes: y flipped on the top face)
          const c = Math.cos(giro);
          const s = Math.sin(giro);
          const rx = m1.x * c - m1.y * s;
          const ry = m1.x * s + m1.y * c;
          local.makeRotationZ(giro).setPosition(lx - rx, (h.lado === 'B' ? ly : -ly) - ry, 0);
        }
      } else if (hu) {
        // put the model's pad 1 on the footprint's pad 1 (or use its KiCad origin)
        let ox = hu.origenKicad?.[0] ?? 0;
        let oy = hu.origenKicad?.[1] ?? 0;
        const [a] = h.pads;
        const p1 = e.d.pads[a];
        const m1 = hu.pads?.find((p) => p.n === '1');
        if (p1 && m1 && h.pads[1] > 0) {
          // footprint-local position of pad 1 (u, KiCad axes) from its board position
          const an = (-h.a * Math.PI) / 180;
          const dx = p1[3] - h.x;
          const dy = p1[4] - h.y;
          const lx = (dx * Math.cos(an) + dy * Math.sin(an)) / 100;
          const ly = (-dx * Math.sin(an) + dy * Math.cos(an)) / 100;
          // (the model's y points up: KiCad's local y flipped on top, the file's own local y on the bottom)
          ox = m1.x - lx;
          oy = h.lado === 'B' ? m1.y - ly : m1.y + ly;
        }
        // a model much smaller or larger than the footprint body (other package size): scale it to fit
        // (not the console parts sized from their own pads: `escala: false`)
        const [x0, y0, x1, y1] = h.m.caja;
        const fw = x1 - x0;
        const fd = y1 - y0;
        let f = 1;
        if (h.m.escala !== false && hu.ancho > 0 && hu.fondo > 0 && fw > 0 && fd > 0) {
          const k2 = Math.sqrt((fw * fd) / (hu.ancho * hu.fondo));
          if (k2 > 1.35 || k2 < 0.7) f = k2;
        }
        local.makeTranslation(-ox, -oy, 0).multiply(new Matrix4().makeScale(f, f, f));
      }
      const m = raiz.matrix.clone().multiply(local);
      // every lead on its pad (same number): no more than half a millimetre beyond the pad's copper
      const desvio = hu?.pads?.length ? desvioPatas(e, h, hu, m) : 0;
      if (desvio <= TOLERANCIA_PATA) {
        if (rev) rev.maxDesvio = Math.max(rev.maxDesvio, desvio);
        e.stats.piezas.biblioteca++;
        return { pl, m };
      }
      rev?.patasFuera.push(`${h.r} (${desvio.toFixed(1).replace('.', ',')} mm)`);
    }
  }
  // Simple bodies built here: also one per distinct footprint description.
  // (the pads' local positions count for the bodies that draw leads, e.g. a 5-lead TO-220)
  const locales = padsLocales(e.d, h);
  // (the bodies built from their pads — TO, DIP and, since 0.10, the console parts — also by their pads)
  const k = `s|${JSON.stringify(h.m)}|${h.v}|${h.l}|${h.mpn ?? ''}|${h.m.tipo === 'to' || h.m.tipo === 'dip' || h.m.clasif || h.m.patas_pads ? JSON.stringify(locales) : ''}`;
  let pl = plantillas.get(k);
  if (pl === undefined) {
    pl = plantilla(cuerpoSimple(h, locales), undefined);
    if (pl && !plantillaSana(pl, h, rev)) pl = null;
    plantillas.set(k, pl);
  }
  e.stats.piezas.propias++;
  return pl ? { pl, m: raiz.matrix.clone() } : null;
}

/** 0.10: the part in the review's tallies (by type, plain boxes, ICs without a marking). */
export function revisarPieza(d: DatosPlaca, h: Huella, pl: Plantilla | null, biblioteca: boolean, rev: RevisionPiezas): void {
  const t = h.m.tipo;
  const e = (rev.porTipo![t] ??= { piezas: 0, triangulos: 0, biblioteca: 0 });
  e.piezas++;
  if (biblioteca) e.biblioteca++;
  if (pl) e.triangulos += pl.piezas.reduce((a, p) => a + p.n / 3, 0);
  if (t === 'caja' || t === 'generico') rev.genericos!.push(h.r);
  const pines = numerosPads(d, h).size;
  // (a SOT-23-5 or SC-70 regulator prints a two- or three-letter code, not drawn: not counted)
  const esCI = t === 'dip' || t === 'soic' || (t === 'sip' && pines > 4) || (t === 'ci' && pines >= 8);
  // a marking is a textured decal (the library's and the simple bodies' alike)
  if (esCI && !pl?.piezas.some((p) => !!(p.mat as MeshStandardMaterial).map && p.n <= 6)) rev.sinRotulo!.push(h.r);
}

/** A template with finite numbers and a sane size; else it is recorded and refused. */
export function plantillaSana(pl: Plantilla, h: Huella, rev?: RevisionPiezas): boolean {
  let n = 0;
  let malos = 0;
  for (const p of pl.piezas) {
    n += p.n;
    if (p.n % 3) malos++;
    for (const a of [p.pos, p.nor]) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i]!)) malos++;
  }
  if (malos) {
    rev?.noFinitas.push(h.r);
    return false;
  }
  if (n > MAX_VERTICES_PLANTILLA) {
    rev?.enormes.push(`${h.r} (${n} vértices)`);
    return false;
  }
  return true;
}

/**
 * How far (mm) a model's leads land beyond the footprint pads with their numbers, once placed by `m`: the
 * distance from each lead to its pad's centre less the pad's half size (0 when every lead is on its pad).
 */
export function desvioPatas(e: MarcoPlaca, h: Huella, hu: HuellaModelo, m: Matrix4): number {
  const [a, n] = h.pads;
  let max = 0;
  const v = new Vector3();
  for (const q of hu.pads ?? []) {
    v.set(q.x, q.y, 0).applyMatrix4(m);
    let mejor = Infinity;
    for (let i = a; i < a + n; i++) {
      const p = e.d.pads[i]!;
      if (p[1] !== q.n) continue;
      const [x, y] = e.p(p[3], p[4]);
      mejor = Math.min(mejor, Math.max(0, Math.hypot(v.x - x, v.y - y) - Math.max(p[5], p[6]) / 200));
    }
    if (mejor < Infinity) max = Math.max(max, mejor);
  }
  return max;
}

/**
 * One mesh per material for all the copies, written in slices between pauses (`sigue`: whether the scene is still
 * alive; `liberables`: where the new geometries go to be disposed).
 */
export async function unirCopias(
  copias: { pl: Plantilla; m: Matrix4 }[],
  pausa: () => Promise<boolean>,
  rev: RevisionPiezas | undefined,
  sigue: () => boolean,
  liberables: { dispose(): void }[],
): Promise<Group> {
  const porMat = new Map<Material, { n: number; pos?: Float32Array; nor?: Float32Array; uv?: Float32Array; k: number }>();
  for (const c of copias)
    for (const p of c.pl.piezas) {
      const e = porMat.get(p.mat) ?? { n: 0, k: 0 };
      e.n += p.n;
      porMat.set(p.mat, e);
    }
  for (const e of porMat.values()) {
    e.pos = new Float32Array(e.n * 3);
    e.nor = new Float32Array(e.n * 3);
    e.uv = new Float32Array(e.n * 2);
  }
  const nm = new Matrix3();
  for (const c of copias) {
    const m = c.m.elements;
    nm.getNormalMatrix(c.m);
    const q = nm.elements;
    for (const p of c.pl.piezas) {
      const e = porMat.get(p.mat)!;
      const P = e.pos!;
      const N = e.nor!;
      let o = e.k * 3;
      for (let i = 0; i < p.n * 3; i += 3, o += 3) {
        const x = p.pos[i]!;
        const y = p.pos[i + 1]!;
        const z = p.pos[i + 2]!;
        P[o] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!;
        P[o + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!;
        P[o + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
        const a = p.nor[i]!;
        const b = p.nor[i + 1]!;
        const d = p.nor[i + 2]!;
        let nx = q[0]! * a + q[3]! * b + q[6]! * d;
        let ny = q[1]! * a + q[4]! * b + q[7]! * d;
        let nz = q[2]! * a + q[5]! * b + q[8]! * d;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l;
        ny /= l;
        nz /= l;
        N[o] = nx;
        N[o + 1] = ny;
        N[o + 2] = nz;
      }
      if (p.uv) e.uv!.set(p.uv, e.k * 2);
      e.k += p.n;
    }
    if (await pausa()) {
      if (!sigue()) break;
    }
  }
  const grupo = new Group();
  for (const [mat, e] of porMat) {
    if (!e.n) continue;
    if (rev) {
      // the merged buffers once more (a template was checked, but a board matrix could still be broken)
      let malos = 0;
      for (const a of [e.pos!, e.nor!]) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i]!)) malos++;
      rev.fusionNoFinitos += malos;
      rev.vertices += e.n;
      rev.triangulos += e.n / 3;
      await pausa();
      if (!sigue()) break;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(e.pos!, 3));
    g.setAttribute('normal', new BufferAttribute(e.nor!, 3));
    g.setAttribute('uv', new BufferAttribute(e.uv!, 2));
    g.computeBoundingSphere();
    const me = new Mesh(g, mat);
    me.matrixAutoUpdate = false;
    grupo.add(me);
    liberables.push(g);
  }
  return grupo;
}
