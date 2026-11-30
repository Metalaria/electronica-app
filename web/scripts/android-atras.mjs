// 2.3: Android's predictive back gesture, for web/scripts/android-preparar.mjs.
//
// How Tauri 2.12 handles «Atrás» on Android (read from the sources in the cargo registry: tauri 2.12.4
// mobile/android/src/main/java/app/tauri/AppPlugin.kt, mobile/android-codegen/TauriActivity.kt, wry 0.57.0
// src/android/kotlin/WryActivity.kt; the project template of tauri-cli 2.12.3 sets targetSdk = 37):
//   - TauriActivity turns WryActivity's own back handling off (handleBackNavigation = false);
//   - AppPlugin registers one androidx OnBackPressedCallback, always enabled: with no JS «back-button» listener (the app
//     registers none) it calls the WebView's goBack() while it can go back, otherwise it disables itself for a moment
//     and calls activity.onBackPressed(), which ends in Activity's default: the task goes to the background;
//   - androidx (activity 1.10.1, from the template) forwards that callback to the platform's OnBackInvokedDispatcher on
//     Android 13+ when the app opts in to predictive back, and to the legacy onBackPressed path otherwise.
// The app's own «what is open on top» (lib/encima.ts, lib/ruta.svelte.ts) is history entries, so goBack() closes an
// overlay or goes back a page, as on the web.
//
// With targetSdk 36+ on a device with Android 16+ predictive back is already the default; on Android 13–15 it is only
// with android:enableOnBackInvokedCallback="true" (which version each of the owner's devices runs is checked on the
// device: README, «Gesto Atrás en Android»). This step writes that attribute
// on <application>, so both devices take the same path (OnBackInvokedCallback → androidx → AppPlugin). What it does NOT
// give: the system's «back to home» preview at the root, because AppPlugin's callback is always enabled (Tauri's code,
// not this app's); making it follow WebView.canGoBack() would need a change in Tauri itself.
//
// Pure functions (tested in Node by tests/enlaces23-unidad.spec.ts) and one that applies them to the project.
import fs from 'node:fs';
import path from 'node:path';

const ATRIBUTO = 'android:enableOnBackInvokedCallback';

/** The manifest with android:enableOnBackInvokedCallback="true" on its one <application> (added or set). Throws without one. */
export function conAtrasPredictivo(xml) {
  const apps = xml.match(/<application\b[^>]*>/g) ?? [];
  if (apps.length !== 1) throw new Error(`se esperaba una única <application> en el manifiesto y hay ${apps.length}.`);
  return xml.replace(/<application\b[^>]*>/, (tag) => {
    if (tag.includes(`${ATRIBUTO}="true"`)) return tag;
    if (tag.includes(`${ATRIBUTO}=`)) return tag.replace(new RegExp(`${ATRIBUTO}="[^"]*"`), `${ATRIBUTO}="true"`);
    return tag.replace(/^<application\b/, `<application\n        ${ATRIBUTO}="true"`);
  });
}

/** Applies it to the generated project. Returns what changed (for the log). */
export function prepararAtrasAndroid(androidDir) {
  const manifiesto = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
  if (!fs.existsSync(manifiesto)) throw new Error(`no existe ${manifiesto}`);
  const antes = fs.readFileSync(manifiesto, 'utf8');
  const despues = conAtrasPredictivo(antes);
  if (despues !== antes) fs.writeFileSync(manifiesto, despues);
  return { manifiesto, cambiado: despues !== antes };
}
