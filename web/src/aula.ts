// 4.0: the entry of the audience's screen of a projected class (aula.html#<curso>; lib/clases40/proyeccion.ts). It
// mounts only the audience's page: none of the app's start-up (stores, synchronisation, the single-tab lock).
import { mount } from 'svelte';
import './app.css';
import AulaPagina from './componentes/clases40/AulaPagina.svelte';

document.documentElement.dataset.tema = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
export default mount(AulaPagina, { target: document.getElementById('aula')! });
