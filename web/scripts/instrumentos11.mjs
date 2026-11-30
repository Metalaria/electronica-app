// 2.3 (brymen23): lessons that are not sections of the book — the hands-on lessons of the bench instruments, one part
// per instrument («brymen»: «Aprenda a usar el Brymen BM869s»; fnirsi23 adds «fnirsi»), listed (titles and order) in
// contenido/lecciones11/instrumentos.yaml; each lesson is contenido/lecciones11/<parte>/<label>.yaml with
// `leccion: <parte>/<label>`. As with the consoles (consolas11.mjs), the lesson generator works on them through a
// synthetic «book» part with one h2 per lesson of the manifest, so `leccion: brymen/brymen-selector` names a section
// like any other; the lessons cite the book's own blocks («cap53#120»: the instrument's section), and the manifest's
// `externas` (each with its source) as citeable blocks of the part «<parte>-fuentes».
// After generation, `completar` adds what the app shows: `aparato` (the instrument) and, on each citation, the section
// of the book it is in or its external source. `partes()` is what lecciones11.mjs publishes in
// libro/lecciones11/partes.json, with tipo «instrumento»: the app (lib/partes-extra.ts, lib/datos.ts) and
// conceptos11.mjs merge them into the book's index, and the course «Taller e instrumentos» lists them (cursos.ts).
// Reads only. Contract: contenido/lecciones11/GUIA.md §14.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

/** The instruments with a part (the ids of lib/leccion12/instrumento/aparatos.ts and lib/partes-extra.ts). */
export const PARTES_INSTRUMENTO = ['brymen', 'fnirsi'];
/** The block colour of the course (the book's workshop chapters). */
const COLOR = '2F5D50';
const ID = /^[a-z0-9][a-z0-9-]*$/;
const SUFIJO_FUENTES = '-fuentes';

export function instrumentos11({ fuentes }) {
  const errores = [];
  const manifiesto = path.join(fuentes, 'instrumentos.yaml');
  /** parte → { aparato, titulo, lecciones: [{ label, titulo }], externas } in the manifest's order */
  const partes = new Map();
  if (fs.existsSync(manifiesto)) {
    let m;
    try {
      m = parse(fs.readFileSync(manifiesto, 'utf8'), { strict: true, uniqueKeys: true });
    } catch (e) {
      errores.push(`instrumentos.yaml: YAML no válido: ${e instanceof Error ? e.message : String(e)}`);
      m = null;
    }
    for (const [p, x] of Object.entries(m?.partes ?? {})) {
      const d = `instrumentos.yaml: ${p}`;
      if (!PARTES_INSTRUMENTO.includes(p) || x?.aparato !== p) {
        errores.push(`${d}: la parte se llama como su instrumento (${PARTES_INSTRUMENTO.join(', ')}) y lleva «aparato: ${p}»`);
        continue;
      }
      for (const k of Object.keys(x)) if (!['aparato', 'titulo', 'lecciones', 'externas'].includes(k)) errores.push(`${d}: clave desconocida «${k}»`);
      if (typeof x.titulo !== 'string' || !x.titulo.trim()) errores.push(`${d}: falta «titulo»`);
      const lecciones = [];
      for (const [i, l] of (x.lecciones ?? []).entries()) {
        if (!l || !ID.test(String(l.label ?? '')) || typeof l.titulo !== 'string' || !l.titulo.trim()) errores.push(`${d}: lección ${i + 1}: { label, titulo }`);
        else if (lecciones.some((y) => y.label === l.label)) errores.push(`${d}: lección «${l.label}» repetida`);
        else lecciones.push({ label: l.label, titulo: l.titulo });
      }
      const externas = [];
      for (const [i, s] of (x.externas ?? []).entries()) {
        const ok = s && typeof s.titulo === 'string' && /^https:\/\//.test(String(s.url ?? '')) && Array.isArray(s.hechos) && s.hechos.length && s.hechos.every((h) => typeof h === 'string' && h.trim());
        if (!ok) errores.push(`${d}: externas ${i + 1}: { titulo, url (https), hechos: [«…»] } (cada hecho, lo que dice la fuente)`);
        else externas.push({ titulo: s.titulo, url: s.url, hechos: s.hechos });
      }
      partes.set(p, { aparato: x.aparato, titulo: String(x.titulo ?? p), lecciones, externas });
    }
  }

  /** The external facts of a part as citeable blocks, with their sources. */
  const fuentesDe = (p) => {
    const x = partes.get(p);
    const bloques = [];
    const origen = [];
    for (const s of x?.externas ?? [])
      for (const h of s.hechos) {
        bloques.push({ t: 'p', html: h });
        origen.push({ titulo: s.titulo, url: s.url });
      }
    return { bloques, origen };
  };

  return {
    errores,
    /** Position of an instrument part among them (after the consoles, in the manifest's order), or -1. */
    orden: (p) => [...partes.keys()].indexOf(p),
    /** The synthetic blocks of an instrument part or of its external facts; undefined for anything else. */
    bloques(p) {
      const x = partes.get(p);
      if (x) return x.lecciones.map((l) => ({ t: 'h2', label: l.label, num: null, html: l.titulo }));
      if (p.endsWith(SUFIJO_FUENTES) && partes.has(p.slice(0, -SUFIJO_FUENTES.length))) return fuentesDe(p.slice(0, -SUFIJO_FUENTES.length)).bloques;
      return undefined;
    },
    /** The lesson as the app shows it: `aparato`, and on each citation its book section or its external source. */
    completar(l, bloquesLibro) {
      const x = partes.get(l.parte);
      if (!x) return l;
      const libro = {};
      for (const [k, c] of Object.entries(l.libro)) {
        const extra = {};
        if (c.parte.endsWith(SUFIJO_FUENTES)) {
          const f = fuentesDe(c.parte.slice(0, -SUFIJO_FUENTES.length)).origen[c.bloque];
          if (f) extra.fuente = f;
        } else {
          const bs = bloquesLibro(c.parte) ?? [];
          for (let i = Math.min(c.bloque, bs.length - 1); i >= 0; i--)
            if (bs[i]?.t === 'h2' && bs[i].label) {
              extra.seccion = bs[i].label;
              break;
            }
        }
        libro[k] = { ...c, ...extra };
      }
      return { ...l, aparato: x.aparato, libro };
    },
    /** The parts for libro/lecciones11/partes.json (only the lessons already written). */
    partes() {
      return Object.fromEntries(
        [...partes].map(([p, x]) => [
          p,
          {
            tipo: 'instrumento',
            titulo: x.titulo,
            color: COLOR,
            aparato: x.aparato,
            secciones: x.lecciones.filter((l) => fs.existsSync(path.join(fuentes, p, `${l.label}.yaml`))).map((l) => ({ num: null, label: l.label, titulo: l.titulo })),
          },
        ]),
      );
    },
  };
}
