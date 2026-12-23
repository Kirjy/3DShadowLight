export interface ConfirmOptions {
  readonly title: string;
  readonly message: string;
  /** Rows shown as a table: [label, before, after]. */
  readonly rows: ReadonlyArray<readonly [string, string, string]>;
  readonly note?: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
}

/**
 * Asks a yes/no question in a modal <dialog>. Resolves true on confirm,
 * false on cancel or Escape. All text is set with textContent.
 */
export function confirmDialog(dialog: HTMLDialogElement, opts: ConfirmOptions): Promise<boolean> {
  const title = document.createElement('h3');
  title.textContent = opts.title;
  const message = document.createElement('p');
  message.textContent = opts.message;

  const table = document.createElement('table');
  for (const cells of opts.rows) {
    const tr = document.createElement('tr');
    cells.forEach((text, k) => {
      const td = document.createElement(k === 0 ? 'th' : 'td');
      td.textContent = k === 2 ? `→ ${text}` : text;
      tr.appendChild(td);
    });
    table.appendChild(tr);
  }

  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = opts.note ?? '';

  const cancel = button(opts.cancelLabel, 'cancel');
  const ok = button(opts.confirmLabel, 'confirm');
  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  actions.append(cancel, ok);

  dialog.replaceChildren(title, message, table, ...(opts.note ? [note] : []), actions);
  return new Promise((resolve) => {
    const finish = (answer: boolean): void => {
      dialog.removeEventListener('close', onClose);
      if (dialog.open) dialog.close();
      resolve(answer);
    };
    const onClose = (): void => finish(false);
    dialog.addEventListener('close', onClose);
    cancel.addEventListener('click', () => finish(false));
    ok.addEventListener('click', () => finish(true));
    dialog.showModal();
    ok.focus();
  });
}

function button(label: string, action: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.action = action;
  b.className = action === 'confirm' ? 'primary' : 'secondary';
  b.textContent = label;
  return b;
}

export interface Choice<T extends string> {
  readonly id: T;
  readonly label: string;
  readonly detail: string;
}

export interface ChoiceOptions<T extends string> {
  readonly title: string;
  readonly message: string;
  readonly choices: readonly Choice<T>[];
  readonly cancelLabel: string;
}

/**
 * Offers several ways forward in a modal <dialog>, one button per choice with
 * a line explaining it. Resolves the chosen id, or null on cancel or Escape.
 */
export function choiceDialog<T extends string>(dialog: HTMLDialogElement, opts: ChoiceOptions<T>): Promise<T | null> {
  const title = document.createElement('h3');
  title.textContent = opts.title;
  const message = document.createElement('p');
  message.textContent = opts.message;

  const list = document.createElement('div');
  list.className = 'dialog-choices';
  const buttons = opts.choices.map((choice) => {
    const b = button(choice.label, 'choice');
    b.dataset.choice = choice.id;
    const detail = document.createElement('span');
    detail.className = 'choice-detail';
    detail.textContent = choice.detail;
    b.appendChild(detail);
    list.appendChild(b);
    return { b, id: choice.id };
  });

  const cancel = button(opts.cancelLabel, 'cancel');
  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  actions.append(cancel);

  dialog.replaceChildren(title, message, list, actions);
  return new Promise((resolve) => {
    const finish = (answer: T | null): void => {
      dialog.removeEventListener('close', onClose);
      if (dialog.open) dialog.close();
      resolve(answer);
    };
    const onClose = (): void => finish(null);
    dialog.addEventListener('close', onClose);
    cancel.addEventListener('click', () => finish(null));
    for (const { b, id } of buttons) b.addEventListener('click', () => finish(id));
    dialog.showModal();
    buttons[0]?.b.focus();
  });
}
