// 2.4: the series of GraficaXY.svelte (appendix M's practices).
export interface SerieXY {
  nombre: string;
  puntos: [number, number][];
  /** 0..3: --acento, --ambar, --mal, --bien */
  color?: number;
  linea?: boolean;
  /** Points drawn hollow (e.g. steps left out). */
  huecos?: boolean;
}

