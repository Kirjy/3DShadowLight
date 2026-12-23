import { msg, onLanguageChange, type Text, tr } from '../i18n';
import { checkSvg } from '../raster/svgValidate';
import { declaredBox, fitInSquare, withBox } from '../raster/svgBox';

const THUMB_SIZE = 128;

export interface UploadOptions {
  readonly root: HTMLElement;
  readonly defaultSvg: string;
  /** Called with the accepted SVG text, or null when "None" is chosen. */
  readonly onChange: (svg: string | null) => void;
}

/**
 * Wires an upload box: file picker, drag and drop, Default / None buttons.
 * Rejected files keep the previous SVG and list what is wrong.
 */
export function setupUpload({ root, defaultSvg, onChange }: UploadOptions): void {
  const input = query<HTMLInputElement>(root, 'input[type=file]');
  const thumb = query<HTMLImageElement>(root, 'img');
  const errors = query<HTMLUListElement>(root, '.upload-errors');
  const drop = query<HTMLElement>(root, '.upload-drop');
  let thumbUrl: string | null = null;
  let shown: readonly Text[] = [];
  const setErrors = (messages: readonly Text[]): void => {
    shown = messages;
    renderErrors(errors, shown);
  };
  onLanguageChange(() => renderErrors(errors, shown));

  const show = (svg: string | null): void => {
    if (thumbUrl) URL.revokeObjectURL(thumbUrl);
    thumbUrl = svg ? URL.createObjectURL(new Blob([thumbnailSvg(svg)], { type: 'image/svg+xml' })) : null;
    if (thumbUrl) thumb.src = thumbUrl;
    else thumb.removeAttribute('src');
  };
  const accept = (svg: string | null): void => {
    setErrors([]);
    show(svg);
    onChange(svg);
  };
  const handleFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    try {
      const text = await file.text();
      const check = checkSvg(text);
      if (check.ok) accept(text);
      else setErrors([msg('uploads.notUsed', { name: file.name }), ...check.errors]);
    } catch {
      setErrors([msg('uploads.readFailed', { name: file.name })]);
    }
  };

  input.addEventListener('change', () => {
    void handleFile(input.files?.[0]);
    input.value = '';
  });
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('dragging');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('dragging');
    void handleFile(e.dataTransfer?.files[0]);
  });
  root.querySelector('[data-action=default]')?.addEventListener('click', () => accept(defaultSvg));
  root.querySelector('[data-action=none]')?.addEventListener('click', () => accept(null));

  show(defaultSvg);
}

/** Same uniform scaling as the model uses, so the thumbnail never looks stretched. */
function thumbnailSvg(svg: string): string {
  try {
    const box = declaredBox(svg);
    if (!box) return svg;
    const { width, height } = fitInSquare(box, THUMB_SIZE);
    return withBox(svg, box, width, height);
  } catch {
    return svg;
  }
}

function renderErrors(list: HTMLUListElement, messages: readonly Text[]): void {
  list.replaceChildren(
    ...messages.map((m) => {
      const li = document.createElement('li');
      li.textContent = tr(m);
      return li;
    }),
  );
}

function query<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}
