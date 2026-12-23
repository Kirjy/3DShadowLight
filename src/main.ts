import './style.css';
import defaultShadowSvg from './defaults/shadow.svg?raw';
import defaultBackgroundSvg from './defaults/background.svg?raw';
import { DEFAULT_PARAMS, type LampParams, validateParams } from './params';
import { computeLayout } from './geometry/projection';
import { buildFusedBody, buildModel, computeStencils, type LampModel } from './model/lamp';
import type { LumImage } from './raster/luminance';
import { rasterizeSvg } from './raster/svgRaster';
import { assemblyNotes, download, geometryToStl, partFiles, zipFiles } from './export/stl';
import { LampScene } from './view/scene';
import { drawStencils, drawTarget } from './view/stencilView';
import type { WallStencil } from './model/wallStencil';
import { createParamControls } from './ui/controls';
import { loadSavedParams, saveParams } from './savedSettings';
import { setupUpload } from './ui/uploads';
import { contentExtent } from './geometry/fit';
import { cropWarning, offerFit } from './ui/fitPrompt';
import { type FloatingFix, floatingChoices, OFFERED_FRAME_WIDTH, offerFloatingFix, paramsForFix } from './ui/floatingPrompt';
import manifoldWasmUrl from 'manifold-3d/manifold.wasm?url';
import { initKernel } from './model/kernel';
import { SPECK_AREA } from './model/wallStencil';
import { languages, msg, onLanguageChange, pickLanguage, setLanguage, type Text, TranslatableError, tr } from './i18n';
import { translatePage } from './i18n/dom';
import { loadSavedLanguage, saveLanguage } from './savedSettings';

type MessageKind = 'error' | 'warn' | 'info';
type ViewId = '3d' | '2d';
interface Message {
  readonly kind: MessageKind;
  readonly text: Text;
}

// Language first, so everything built below starts in it.
setLanguage(pickLanguage(loadSavedLanguage(document), navigator.languages));
translatePage(document);

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}

const ui = {
  generate: el<HTMLButtonElement>('generate'),
  exportParts: el<HTMLButtonElement>('export-parts'),
  exportFused: el<HTMLButtonElement>('export-fused'),
  messages: el<HTMLUListElement>('messages'),
  busy: el<HTMLDivElement>('busy'),
  busyText: el<HTMLSpanElement>('busy-text'),
  stale: el<HTMLDivElement>('stale'),
  empty: el<HTMLDivElement>('empty-state'),
  lightToggle: el<HTMLInputElement>('light-toggle'),
  targetCanvas: el<HTMLCanvasElement>('target-canvas'),
  stencilCanvas: el<HTMLCanvasElement>('stencil-canvas'),
  fitWarning: el<HTMLDivElement>('fit-warning'),
  fitWarningText: el<HTMLSpanElement>('fit-warning-text'),
  fitButton: el<HTMLButtonElement>('fit-button'),
  dialog: el<HTMLDialogElement>('confirm-dialog'),
};

const state = {
  shadowSvg: defaultShadowSvg as string,
  backgroundSvg: defaultBackgroundSvg as string | null,
  model: null as LampModel | null,
  /** False when the walls have loose parts that only the one-body export holds together. */
  partsAllowed: true,
  stencils: [] as readonly WallStencil[],
  view: '3d' as ViewId,
  busy: false,
};

/** Rasters are 16 MB each: keep only those of the SVGs currently in use. */
const rasterCache = new Map<string, Promise<LumImage>>();
function raster(svg: string): Promise<LumImage> {
  for (const key of rasterCache.keys()) {
    if (key !== state.shadowSvg && key !== state.backgroundSvg) rasterCache.delete(key);
  }
  let cached = rasterCache.get(svg);
  if (!cached) {
    cached = rasterizeSvg(svg);
    cached.catch(() => rasterCache.delete(svg));
    rasterCache.set(svg, cached);
  }
  return cached;
}

/** How far the shadow drawing's black content reaches, per SVG (only the current one is kept). */
const extentCache = new Map<string, Promise<number>>();
function extentOf(svg: string): Promise<number> {
  for (const key of extentCache.keys()) if (key !== svg) extentCache.delete(key);
  let cached = extentCache.get(svg);
  if (!cached) {
    cached = raster(svg).then(contentExtent);
    cached.catch(() => extentCache.delete(svg));
    extentCache.set(svg, cached);
  }
  return cached;
}

interface Inputs {
  readonly params: LampParams;
  readonly shadowSvg: string;
  readonly backgroundSvg: string | null;
}

function snapshotInputs(): Inputs {
  return { params: controls.get(), shadowSvg: state.shadowSvg, backgroundSvg: state.backgroundSvg };
}

function sameInputs(a: Inputs, b: Inputs): boolean {
  return a.params === b.params && a.shadowSvg === b.shadowSvg && a.backgroundSvg === b.backgroundSvg;
}

const scene = new LampScene(el('view-3d'));
/** The solid-geometry engine (WebAssembly) starts loading right away. */
const kernelReady = initKernel(manifoldWasmUrl);
kernelReady.catch((err: unknown) => showMessages([{ kind: 'error', text: msg('messages.engineFailed', { error: errorText(err) }) }]));
const controls = createParamControls(el('params-basic'), el('params-advanced'), onSettingsChanged);

setupUpload({
  root: el('upload-shadow'),
  defaultSvg: defaultShadowSvg,
  onChange: (svg) => {
    state.shadowSvg = svg ?? defaultShadowSvg;
    onSettingsChanged();
  },
});
setupUpload({
  root: el('upload-background'),
  defaultSvg: defaultBackgroundSvg,
  onChange: (svg) => {
    state.backgroundSvg = svg;
    onSettingsChanged();
  },
});

/** Wait after the last shadow size change before asking whether to make the drawing fit. */
const FIT_PROMPT_DELAY_MS = 500;
let fitPromptTimer: ReturnType<typeof setTimeout> | undefined;
let lastShadowScale: number | null = null;
/** Set while the app itself changes the settings, so it never asks about its own changes. */
let applyingSettings = false;

function setParams(params: LampParams): void {
  applyingSettings = true;
  try {
    controls.set(params);
  } finally {
    applyingSettings = false;
  }
}

function onShadowScaleChanged(): void {
  const scale = controls.get().shadowScale;
  if (scale === lastShadowScale) return;
  const first = lastShadowScale === null;
  lastShadowScale = scale;
  clearTimeout(fitPromptTimer);
  if (first || applyingSettings) return;
  scheduleFitPrompt();
}

function scheduleFitPrompt(): void {
  fitPromptTimer = setTimeout(() => {
    // Still adjusting, or generating (its own question may come up): ask later.
    if (controls.isDragging() || state.busy) scheduleFitPrompt();
    else void promptFit();
  }, FIT_PROMPT_DELAY_MS);
}

function onSettingsChanged(): void {
  onShadowScaleChanged();
  saveParams(document, controls.get());
  const errors = validateParams(controls.get());
  showMessages(errors.map((text) => ({ kind: 'error' as const, text })));
  ui.generate.disabled = state.busy || errors.length > 0;
  ui.stale.hidden = state.model === null;
  void refreshTarget();
  void updateFitWarning();
}

let fitToken = 0;
/** Keeps a warning visible while the drawing reaches past what the walls can shade. */
async function updateFitWarning(): Promise<void> {
  const token = ++fitToken;
  const params = controls.get();
  if (validateParams(params).length > 0) {
    showFitWarning([]);
    return;
  }
  try {
    const text = cropWarning(params, await extentOf(state.shadowSvg));
    if (token !== fitToken) return;
    showFitWarning(text ? [text] : []);
  } catch {
    showFitWarning([]); // rendering errors are reported by the 2D view and Generate
  }
}

/** Asks whether to change other settings so the whole drawing is shadowed. */
async function promptFit(): Promise<void> {
  const params = controls.get();
  if (ui.dialog.open || validateParams(params).length > 0) return;
  try {
    const outcome = await offerFit(ui.dialog, params, await extentOf(state.shadowSvg));
    if (outcome.kind === 'updated') setParams(outcome.params);
    if (outcome.kind === 'impossible') {
      showFitWarning([outcome.reason, msg(params.frameWidth > 0 ? 'fit.reduceScaleOrFrame' : 'fit.reduceScale')]);
    }
  } catch (err) {
    showMessages([{ kind: 'error', text: errorText(err) }]);
  }
}

let refreshToken = 0;
async function refreshTarget(): Promise<void> {
  if (state.view !== '2d') return;
  const token = ++refreshToken;
  const params = controls.get();
  drawStencils(ui.stencilCanvas, state.stencils);
  if (validateParams(params).length > 0) return;
  try {
    const image = await raster(state.shadowSvg);
    if (token !== refreshToken) return; // a newer refresh superseded this one
    drawTarget(ui.targetCanvas, image, computeLayout(params), params);
  } catch (err) {
    showMessages([{ kind: 'error', text: errorText(err) }]);
  }
}

/** A generation that found loose parts, kept so the user can pick how to hold them. */
interface LooseParts {
  readonly inputs: Inputs;
  readonly stencils: readonly WallStencil[];
  readonly background: LumImage | null;
  readonly parts: number;
  readonly supportsOn: boolean;
  readonly frameHoldsAll: boolean;
  readonly oneBodyPrintable: boolean;
}

async function generate(): Promise<void> {
  const inputs = snapshotInputs();
  const { params } = inputs;
  setBusy(true, msg('busy.generating'));
  await nextPaint();
  let loose: LooseParts | null = null;
  try {
    await kernelReady;
    const shadow = await raster(inputs.shadowSvg);
    const background = inputs.backgroundSvg ? await raster(inputs.backgroundSvg) : null;
    const result = computeStencils(params, shadow);
    state.stencils = result.stencils;
    if (!result.ok) {
      setModel(null);
      showMessages(result.errors.map((text) => ({ kind: 'error' as const, text })));
      if (result.stencils.length > 0) {
        switchView('2d');
        loose = {
          inputs,
          stencils: result.stencils,
          background,
          parts: result.stencils.reduce((n, s) => n + s.floatingParts, 0),
          supportsOn: params.supportWidth > 0,
          frameHoldsAll: params.frameWidth < OFFERED_FRAME_WIDTH && computeStencils({ ...params, frameWidth: OFFERED_FRAME_WIDTH }, shadow).ok,
          oneBodyPrintable: result.oneBodyPrintable,
        };
      }
    } else {
      showGenerated(inputs, buildModel(params, result.stencils, background), result.supportsAdded, result.specksRemoved);
    }
  } catch (err) {
    setModel(null);
    showMessages([{ kind: 'error', text: msg('messages.generationFailed', { error: errorText(err) }) }]);
  } finally {
    setBusy(false);
    void refreshTarget();
  }
  // After the busy overlay is gone: ask how to hold the loose parts.
  if (loose) await handleLooseParts(loose);
}

function showGenerated(inputs: Inputs, model: LampModel, supportsAdded: number, specksRemoved: number): void {
  setModel(model);
  // Settings changed while generating: the model shows the old ones.
  ui.stale.hidden = sameInputs(inputs, snapshotInputs());
  const notes: Message[] = [{ kind: 'info', text: msg('messages.generated') }];
  if (supportsAdded > 0) {
    notes.push({ kind: 'info', text: msg('messages.supportsAdded', { count: supportsAdded }) });
  }
  if (specksRemoved > 0) {
    notes.push({ kind: 'warn', text: msg('messages.specks', { count: specksRemoved, area: SPECK_AREA }) });
  }
  showMessages(notes);
  switchView('3d');
}

/** Offers supports, a thin border or the one-body export, whichever works, and applies the choice. */
async function handleLooseParts(loose: LooseParts): Promise<void> {
  // Settings changed meanwhile, another question is open, or nothing would help: the errors stay shown.
  if (!sameInputs(loose.inputs, snapshotInputs()) || ui.dialog.open || floatingChoices(loose).length === 0) return;
  let fix: FloatingFix | null;
  try {
    fix = await offerFloatingFix(ui.dialog, loose);
  } catch (err) {
    showMessages([{ kind: 'error', text: errorText(err) }]);
    return;
  }
  if (!fix || !sameInputs(loose.inputs, snapshotInputs())) return;
  const next = paramsForFix(loose.inputs.params, fix);
  if (next) {
    setParams(next);
    await generate();
    return;
  }
  setBusy(true, msg('busy.generating'));
  await nextPaint();
  try {
    setModel(buildModel(loose.inputs.params, loose.stencils, loose.background), { partsAllowed: false });
    ui.stale.hidden = sameInputs(loose.inputs, snapshotInputs());
    showMessages([
      { kind: 'warn', text: msg('messages.oneBodyOnly') },
    ]);
    switchView('3d');
  } catch (err) {
    setModel(null);
    showMessages([{ kind: 'error', text: msg('messages.generationFailed', { error: errorText(err) }) }]);
  } finally {
    setBusy(false);
  }
}

function setModel(model: LampModel | null, opts: { readonly partsAllowed: boolean } = { partsAllowed: true }): void {
  state.model = model;
  state.partsAllowed = opts.partsAllowed;
  scene.setModel(model);
  ui.empty.hidden = model !== null;
  ui.stale.hidden = true;
  ui.exportParts.disabled = model === null || !state.partsAllowed;
  ui.exportFused.disabled = model === null;
}

async function exportParts(): Promise<void> {
  const model = state.model;
  if (!model || !state.partsAllowed) return;
  const zip = zipFiles(partFiles(model), assemblyNotes(model));
  download(zip, 'shadow-lamp-parts.zip', 'application/zip');
}

async function exportFused(): Promise<void> {
  const model = state.model;
  if (!model) return;
  setBusy(true, msg('busy.merging'));
  await nextPaint();
  try {
    download(geometryToStl(buildFusedBody(model)), 'shadow-lamp-one-body.stl', 'model/stl');
  } catch (err) {
    showMessages([{ kind: 'error', text: msg('messages.exportFailed', { error: errorText(err) }) }]);
  } finally {
    setBusy(false);
  }
}

function switchView(view: ViewId): void {
  state.view = view;
  document.querySelectorAll<HTMLButtonElement>('.tab').forEach((tab) => {
    const active = tab.dataset.view === view;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  el('view-3d').classList.toggle('active', view === '3d');
  el('view-2d').classList.toggle('active', view === '2d');
  void refreshTarget();
}

function setBusy(on: boolean, text: Text = ''): void {
  state.busy = on;
  shown.busy = text;
  ui.busy.hidden = !on;
  ui.busyText.textContent = tr(text);
  ui.generate.disabled = on || validateParams(controls.get()).length > 0;
  ui.exportParts.disabled = on || state.model === null || !state.partsAllowed;
  ui.exportFused.disabled = on || state.model === null;
}

/** Messages and texts on screen, kept untranslated so a language change can render them again. */
const shown = {
  messages: [] as readonly Message[],
  fitWarning: [] as readonly Text[],
  busy: '' as Text,
};

function showMessages(items: readonly Message[]): void {
  shown.messages = items;
  ui.messages.replaceChildren(
    ...items.map(({ kind, text }) => {
      const li = document.createElement('li');
      li.className = kind;
      li.textContent = tr(text);
      return li;
    }),
  );
}

function showFitWarning(texts: readonly Text[]): void {
  shown.fitWarning = texts;
  ui.fitWarning.hidden = texts.length === 0;
  ui.fitWarningText.textContent = texts.map(tr).join(' ');
}

function errorText(err: unknown): Text {
  if (err instanceof TranslatableError) return err.text;
  return err instanceof Error ? err.message : msg('messages.unexpected');
}

const PAINT_FALLBACK_MS = 100;
/** Lets the browser paint the spinner before heavy synchronous work (rAF never fires in hidden tabs). */
function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      setTimeout(resolve, 0);
    };
    requestAnimationFrame(finish);
    setTimeout(finish, PAINT_FALLBACK_MS);
  });
}

ui.generate.addEventListener('click', () => void generate());
ui.fitButton.addEventListener('click', () => void promptFit());
ui.exportParts.addEventListener('click', () => void exportParts());
ui.exportFused.addEventListener('click', () => void exportFused());
ui.lightToggle.addEventListener('change', () => scene.setLightMode(ui.lightToggle.checked));
el('reset-params').addEventListener('click', () => setParams(DEFAULT_PARAMS));
document.querySelectorAll<HTMLButtonElement>('.tab').forEach((tab) => {
  tab.addEventListener('click', () => switchView(tab.dataset.view === '2d' ? '2d' : '3d'));
});
window.addEventListener('resize', () => void refreshTarget());

// Language selector: one option per locale file, each named in its own language.
const languageSelect = el<HTMLSelectElement>('language');
languageSelect.replaceChildren(
  ...languages().map(({ code, name }) => {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = name;
    return option;
  }),
);
languageSelect.value = document.documentElement.lang;
languageSelect.addEventListener('change', () => {
  setLanguage(languageSelect.value);
  saveLanguage(document, languageSelect.value);
});
onLanguageChange(() => {
  translatePage(document);
  languageSelect.value = document.documentElement.lang;
  showMessages(shown.messages);
  showFitWarning(shown.fitWarning);
  ui.busyText.textContent = tr(shown.busy);
  void refreshTarget();
});

const savedParams = loadSavedParams(document);
if (savedParams) setParams(savedParams);
onSettingsChanged();
