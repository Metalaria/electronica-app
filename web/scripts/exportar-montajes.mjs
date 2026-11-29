// 2.3 (montajes23): writes the breadboard layout of each practice of chapter 22 (src/componentes/protoboard/montajes.ts,
// the plan both guides of the app use) as one JSON file per practice, format «epa-montaje-1», for the book's figures:
// the book keeps them as data in Fuentes/montajes/ and draws them with Fuentes/herramientas/montaje_protoboard.py.
//
//   node scripts/exportar-montajes.mjs <carpeta>          e.g. node scripts/exportar-montajes.mjs "$EPA_FUENTES/montajes"
//
// Run from web/ (Node 22 runs the TypeScript sources directly). Prints one line per file written.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const destino = process.argv[2];
if (!destino) {
  console.error('Uso: node scripts/exportar-montajes.mjs <carpeta de destino>');
  process.exit(2);
}
const { MONTAJES, exportarMontaje } = await import(path.join(web, 'src/componentes/protoboard/montajes.ts'));
fs.mkdirSync(destino, { recursive: true });
for (const m of MONTAJES) {
  const datos = exportarMontaje(m.n);
  const fichero = path.join(destino, `prac-${m.n}.json`);
  fs.writeFileSync(fichero, `${JSON.stringify(datos, null, 1)}\n`);
  console.log(`${fichero}: ${datos.piezas.length} piezas, ${datos.cables.length} cables, ${datos.equipos.length} equipos`);
}
