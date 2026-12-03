// 2.5 (point 5 of the nine, app25b): one «Banco». Laboratory, practices, the bench, the guided assemblies,
// «Caracterizar el banco» and the instruments' lessons overlapped as separate entries; the page #/banco
// (componentes/banco25b/PaginaBanco.svelte) gathers them by what the reader wants to do — learn an instrument, build a
// practice of the book, measure his bench, open records — ordered by the instruments connected now. Every former
// route stays as it was (#/instrumentos…, #/protoboard/practica/<n>, #/leccion/brymen|fnirsi/…, epa://abrir/…).
// Pure (no DOM, no Svelte; runs in Node).

export type IdIntencion = 'aprender' | 'montar' | 'medir' | 'registros';

/** How an instrument stands for the page. */
export type SituacionAparato = 'conectado' | 'sin-conectar' | 'no-disponible';

export interface Intencion {
  id: IdIntencion;
  titulo: string;
  /** Why it is where it is, one sentence (empty when there is nothing to say). */
  porque: string;
}

export const TITULO_INTENCION: Record<IdIntencion, string> = {
  aprender: 'Aprender a usar un aparato',
  montar: 'Montar una práctica del libro',
  medir: 'Medir su banco',
  registros: 'Abrir registros',
};

/**
 * The four intents in the order that suits the instruments connected now and the bench profile:
 *   - both connected: measuring the bench first while the profile is empty (the practices then use it), else the
 *     book's practices first;
 *   - only the Brymen: the practices first (the assembly guides on the reader's breadboard read the Brymen);
 *   - only the FNIRSI, or none: learning first, then the practices (the bench simulates what is not connected);
 *   - a platform that reads neither: learning and the practices, measuring last (it needs the instruments).
 * Opening records is always last: it needs files, not instruments.
 */
export function ordenarIntenciones(o: { brymen: SituacionAparato; fnirsi: SituacionAparato; /** null: not loaded yet. */ perfilVacio: boolean | null }): Intencion[] {
  const bm = o.brymen === 'conectado';
  const fn = o.fnirsi === 'conectado';
  const ninguno = o.brymen === 'no-disponible' && o.fnirsi === 'no-disponible';
  const i = (id: IdIntencion, porque = ''): Intencion => ({ id, titulo: TITULO_INTENCION[id], porque });
  if (bm && fn)
    return o.perfilVacio
      ? [
          i('medir', 'Tiene los dos aparatos conectados y el perfil de su banco está vacío: empiece por medirlos.'),
          i('montar'),
          i('aprender'),
          i('registros'),
        ]
      : [
          i('montar', o.perfilVacio === false ? 'Tiene los dos aparatos conectados y su perfil del banco ya tiene resultados.' : 'Tiene los dos aparatos conectados.'),
          i('medir'),
          i('aprender'),
          i('registros'),
        ];
  if (bm) return [i('montar', 'Tiene el Brymen conectado: las guías de montaje en su protoboard leen su lectura.'), i('aprender'), i('medir', 'Casi todas estas prácticas necesitan también el FNIRSI.'), i('registros')];
  if (ninguno)
    return [
      i('aprender'),
      i('montar', 'Sin aparatos que leer en esta plataforma, el banco usa el Brymen y el FNIRSI simulados.'),
      i('registros'),
      i('medir', 'Esta plataforma no puede leer sus aparatos: hace falta la aplicación instalada (Windows, macOS o Android) o un navegador de escritorio con WebHID (Chrome o Edge).'),
    ];
  if (fn) return [i('aprender'), i('montar', 'Tiene el FNIRSI conectado; lo que no esté conectado, el banco lo simula.'), i('medir', 'Casi todas estas prácticas necesitan también el Brymen.'), i('registros')];
  return [i('aprender'), i('montar', 'Sin aparatos conectados, el banco usa el Brymen y el FNIRSI simulados.'), i('medir', 'Conecte sus aparatos para estas prácticas.'), i('registros')];
}

/** How an instrument stands, from its connection. */
export function situacionAparato(c: { disponible: boolean; estado: string }): SituacionAparato {
  if (!c.disponible) return 'no-disponible';
  return c.estado === 'conectado' ? 'conectado' : 'sin-conectar';
}

// ------------------------------------------------------------------ the routes of the page

export type SubrutaBanco = 'portada' | 'empezar' | 'pantalla' | 'registros';

/** #/banco[/empezar|/pantalla|/registros]: what to show for `ancla` (anything else: the page itself). */
export function subrutaBanco(ancla: string): SubrutaBanco {
  const a = ancla.split('/')[0] ?? '';
  return a === 'empezar' || a === 'pantalla' || a === 'registros' ? a : 'portada';
}
