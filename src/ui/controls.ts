import { t } from '../i18n';
import { DEFAULT_PARAMS, type LampParams, PARAM_SPECS, type ParamSpec } from '../params';

export interface ParamControls {
  get(): LampParams;
  set(params: LampParams): void;
  /** True while a slider is held down. */
  isDragging(): boolean;
}

/** Builds a slider + number input per parameter; calls onChange with a fresh params object. */
export function createParamControls(
  basic: HTMLElement,
  advanced: HTMLElement,
  onChange: (params: LampParams) => void,
): ParamControls {
  let current: LampParams = { ...DEFAULT_PARAMS };
  let dragging = false;
  const stopDragging = (): void => {
    dragging = false;
  };
  window.addEventListener('pointerup', stopDragging);
  window.addEventListener('pointercancel', stopDragging);
  const inputs = new Map<keyof LampParams, { range: HTMLInputElement; num: HTMLInputElement }>();

  for (const spec of PARAM_SPECS) {
    const { row, range, num } = paramRow(spec, current[spec.key]);
    const update = (raw: string, source: HTMLInputElement): void => {
      const value = Number(raw);
      if (raw.trim() === '' || !Number.isFinite(value)) {
        source.value = String(current[spec.key]); // never show a value we are not using
        return;
      }
      if (source !== range) range.value = String(value);
      if (source !== num) num.value = String(value);
      current = { ...current, [spec.key]: value };
      onChange(current);
    };
    range.addEventListener('input', () => update(range.value, range));
    range.addEventListener('pointerdown', () => {
      dragging = true;
    });
    num.addEventListener('change', () => update(num.value, num));
    inputs.set(spec.key, { range, num });
    (spec.advanced ? advanced : basic).appendChild(row);
  }

  return {
    get: () => current,
    isDragging: () => dragging,
    set(params: LampParams): void {
      current = { ...params };
      for (const [key, { range, num }] of inputs) {
        range.value = String(params[key]);
        num.value = String(params[key]);
      }
      onChange(current);
    },
  };
}

function paramRow(spec: ParamSpec, value: number): { row: HTMLElement; range: HTMLInputElement; num: HTMLInputElement } {
  const id = `param-${spec.key}`;
  const row = document.createElement('div');
  row.className = 'param';

  const label = document.createElement('label');
  label.htmlFor = id;
  const text = document.createElement('span');
  text.dataset.i18n = `params.${spec.key}`;
  text.textContent = t(`params.${spec.key}`);
  label.appendChild(text);

  const valueBox = document.createElement('span');
  valueBox.className = 'value';
  const num = numberInput(spec, value);
  num.id = id;
  const unit = document.createElement('span');
  unit.textContent = spec.unit;
  valueBox.append(num, unit);
  label.appendChild(valueBox);

  const range = numberInput(spec, value);
  range.type = 'range';
  range.dataset.i18nAttr = `aria-label:params.${spec.key}`;
  range.setAttribute('aria-label', t(`params.${spec.key}`));
  row.append(label, range);
  return { row, range, num };
}

function numberInput(spec: ParamSpec, value: number): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'number';
  input.min = String(spec.min);
  input.max = String(spec.max);
  input.step = String(spec.step);
  input.value = String(value);
  return input;
}
