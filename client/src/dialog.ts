// Gesprächsfenster: Name und Rolle der Figur, ihr Text, darunter die Antworten als Knöpfe.
// Der Server entscheidet, was als Nächstes kommt; das Fenster zeigt nur an und schickt die Wahl.

export class DialogWindow {
  readonly el: HTMLElement;
  /** Figur, mit der gerade gesprochen wird */
  npc: number | null = null;

  constructor(private readonly answer: (npc: number, option: string) => void) {
    const el = document.createElement('section');
    el.id = 'dialog-window';
    el.className = 'window float-window';
    el.hidden = true;
    el.setAttribute('aria-label', 'Gespräch');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
    this.el = el;
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(npc: number, name: string, role: string, text: string, options: { id: string; label: string }[]): void {
    this.npc = npc;
    const el = this.el;
    el.replaceChildren();
    const head = document.createElement('div');
    head.className = 'win-head';
    head.textContent = name;
    const muted = document.createElement('span');
    muted.className = 'muted';
    muted.textContent = role;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.setAttribute('aria-label', 'Schließen');
    close.textContent = '×';
    close.onclick = () => this.close();
    head.append(muted, close);
    const p = document.createElement('p');
    p.className = 'dialog-text';
    p.textContent = text;
    const list = document.createElement('div');
    list.className = 'dialog-options';
    for (const o of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = o.label;
      b.onclick = () => {
        this.close();
        if (o.id !== 'bye') this.answer(npc, o.id);
      };
      list.append(b);
    }
    el.append(head, p, list);
    el.hidden = false;
    (list.querySelector('button') as HTMLButtonElement | null)?.focus({ preventScroll: true });
  }

  close(): void {
    this.el.hidden = true;
    this.npc = null;
  }
}
