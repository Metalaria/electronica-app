// 2.5 (point 5 of the nine, app25b): one «Banco». Laboratory, practices, the bench, the guided assemblies,
// «Caracterizar el banco» and the instruments' lessons overlapped as separate entries; the page #/banco
// (componentes/banco25b/PaginaBanco.svelte) gathers them by what the reader wants to do — learn an instrument, build a
// practice of the book, measure his bench, open records — ordered by the instruments connected now. Every former
// route stays as it was (#/instrumentos…, #/protoboard/practica/<n>, #/leccion/brymen|fnirsi/…, epa://abrir/…).
// 3.0 (point 6): the page no longer orders those four intents (Medir › Banco shows the panel of the bench and what to
// measure); its routes stay here.
// Pure (no DOM, no Svelte; runs in Node).

/** How an instrument stands for the page. */
export type SituacionAparato = 'conectado' | 'sin-conectar' | 'no-disponible';

/** How an instrument stands, from its connection. */
export function situacionAparato(c: { disponible: boolean; estado: string }): SituacionAparato {
  if (!c.disponible) return 'no-disponible';
  return c.estado === 'conectado' ? 'conectado' : 'sin-conectar';
}

// ------------------------------------------------------------------ the routes of the page

/**
 * 3.0 (app30a): «ordenes», the book's measurements as orders (#/banco/ordenes[/<id>], componentes/banco30).
 * 3.0 (app30c): «circuito», from the schematic to the measurement (#/banco/circuito[/editor[/<id>]|/practica/<n>],
 * componentes/medida30).
 */
export type SubrutaBanco = 'portada' | 'empezar' | 'pantalla' | 'registros' | 'ordenes' | 'circuito';

/** #/banco[/empezar|/pantalla|/registros|/ordenes|/circuito]: what to show for `ancla` (anything else: the page itself). */
export function subrutaBanco(ancla: string): SubrutaBanco {
  const a = ancla.split('/')[0] ?? '';
  return a === 'empezar' || a === 'pantalla' || a === 'registros' || a === 'ordenes' || a === 'circuito' ? a : 'portada';
}
