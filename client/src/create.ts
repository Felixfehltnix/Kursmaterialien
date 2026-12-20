// Charaktererstellung: Name, Geschlecht, Körperbau, Frisur und Haarfarbe, mit drehender Vorschau.

import { BUILDS, HAIR_STYLES, LABELS, type Look, SEXES, defaultLook, sanitizeLook, sanitizeName } from '../../shared/src/look.js';
import { OX, OY, SH, SW, figureSprite, frameAt, headLayer } from './figure/compose.js';

export interface Character {
  name: string;
  look: Look;
}

const STORE_KEY = 'swift-tuttle:figur';

export function loadCharacter(): Character | null {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as { name?: unknown; look?: unknown } | null;
    const name = sanitizeName(raw?.name);
    return name ? { name, look: sanitizeLook(raw?.look) } : null;
  } catch {
    return null;
  }
}

export function saveCharacter(c: Character): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(c));
  } catch {
    // Ohne Speicher geht es auch, dann wird beim nächsten Mal neu erstellt
  }
}

const HAIR_SWATCHES = [28, 12, 45, 0, 200, 270, 120, 330];

/** Zeigt die Erstellung und liefert die fertige Figur. */
export function createCharacter(previous: Character | null): Promise<Character>;
/** Mit `cancellable` gibt es einen Knopf „Zurück“; dann kommt null zurück. */
export function createCharacter(previous: Character | null, cancellable: true, goLabel?: string): Promise<Character | null>;
export function createCharacter(previous: Character | null, cancellable = false, goLabel = 'Losspielen'): Promise<Character | null> {
  return new Promise((resolve) => {
    const look: Look = previous ? { ...previous.look } : defaultLook('m');
    let hairPicked = previous !== null;
    const root = document.createElement('div');
    root.id = 'create';
    root.innerHTML = `
      <div class="create-card window">
        <h1>Neue Figur</h1>
        <div class="create-body">
          <div class="create-preview"><canvas width="${SW}" height="${SH}" aria-label="Vorschau der Figur"></canvas>
            <div class="create-turn"><button type="button" data-turn="-1" aria-label="Nach links drehen">◀</button><button type="button" data-turn="1" aria-label="Nach rechts drehen">▶</button></div>
          </div>
          <div class="create-form">
            <label class="create-row">Name <input id="create-name" maxlength="16" autocomplete="off" spellcheck="false" placeholder="2–16 Zeichen"></label>
            <div class="create-row"><span>Geschlecht</span><div class="seg" data-key="sex"></div></div>
            <div class="create-row"><span>Körperbau</span><div class="seg" data-key="build"></div></div>
            <div class="create-row"><span>Haarfarbe</span><div class="hue-row"><input id="create-hue" type="range" min="0" max="359" aria-label="Haarfarbe"><div class="swatches"></div></div></div>
            <div class="create-row top"><span>Frisur</span><div class="hair-grid"></div></div>
          </div>
        </div>
        <p class="create-note muted">Die Kleidung hängt an der Klasse: Am Anfang trägt jede Figur das Novice-Gewand.</p>
        <div class="create-foot"><span class="create-error" aria-live="polite"></span>${cancellable ? '<button type="button" id="create-back">Zurück</button>' : ''}<button type="button" class="primary" id="create-go">${goLabel}</button></div>
      </div>`;
    document.body.append(root);

    const nameInput = root.querySelector<HTMLInputElement>('#create-name')!;
    nameInput.value = previous?.name ?? '';
    const hue = root.querySelector<HTMLInputElement>('#create-hue')!;
    hue.value = String(look.hue);
    const error = root.querySelector<HTMLSpanElement>('.create-error')!;

    // Umschalter für Geschlecht und Körperbau
    const segs: Record<'sex' | 'build', readonly string[]> = { sex: SEXES, build: BUILDS };
    const refreshSegs = (): void => {
      for (const el of root.querySelectorAll<HTMLDivElement>('.seg')) {
        const key = el.dataset.key as 'sex' | 'build';
        for (const b of el.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === look[key]));
      }
    };
    for (const el of root.querySelectorAll<HTMLDivElement>('.seg')) {
      const key = el.dataset.key as 'sex' | 'build';
      for (const v of segs[key]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.v = v;
        b.textContent = (LABELS[key] as Record<string, string>)[v];
        b.addEventListener('click', () => {
          (look as unknown as Record<string, string>)[key] = v;
          if (key === 'sex' && !hairPicked) look.hair = v === 'f' ? 'long' : 'spiky';
          refreshSegs();
          refreshHair();
        });
        el.append(b);
      }
    }

    // Farbfelder für schnelle Haarfarben
    const sw = root.querySelector('.swatches')!;
    for (const h of HAIR_SWATCHES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.background = `hsl(${h} 46% 52%)`;
      b.setAttribute('aria-label', `Haarfarbe ${h}`);
      b.addEventListener('click', () => {
        look.hue = h;
        hue.value = String(h);
      });
      sw.append(b);
    }
    hue.addEventListener('input', () => (look.hue = Number(hue.value)));

    // Frisurenauswahl mit kleinen Köpfen
    const grid = root.querySelector('.hair-grid')!;
    const hairButtons = HAIR_STYLES.map((style) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hair-cell';
      const c = document.createElement('canvas');
      c.width = SW;
      c.height = 46;
      const label = document.createElement('span');
      label.textContent = LABELS.hair[style];
      b.append(c, label);
      b.addEventListener('click', () => {
        look.hair = style;
        hairPicked = true;
        refreshHair();
      });
      grid.append(b);
      return { style, b, c };
    });
    let hairDrawnFor = '';
    const refreshHair = (): void => {
      for (const h of hairButtons) h.b.setAttribute('aria-pressed', String(h.style === look.hair));
      const key = `${look.sex}|${look.hue}`;
      if (key === hairDrawnFor) return;
      hairDrawnFor = key;
      for (const h of hairButtons) {
        const g = h.c.getContext('2d')!;
        g.clearRect(0, 0, SW, 46);
        g.drawImage(headLayer({ ...look, hair: h.style, top: 'none', mid: 'none', low: 'none' }, 0), 0, -4);
      }
    };
    refreshSegs();
    refreshHair();

    // Vorschau: dreht sich langsam, kann auch von Hand gedreht werden
    const preview = root.querySelector<HTMLCanvasElement>('.create-preview canvas')!;
    const pg = preview.getContext('2d')!;
    let turn = 0;
    let manualUntil = 0;
    root.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach((b) =>
      b.addEventListener('click', () => {
        turn = (turn + Number(b.dataset.turn) + 8) % 8;
        manualUntil = performance.now() + 6000;
      }),
    );
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number): void => {
      if (now > manualUntil) turn = Math.floor(Math.max(0, now - t0) / 1500) % 8;
      pg.clearRect(0, 0, SW, SH);
      pg.fillStyle = 'rgb(60 70 40 / 0.25)';
      for (let dy = -2; dy <= 2; dy++) {
        const w = Math.round(12 * Math.sqrt(1 - (dy / 2.6) ** 2));
        pg.fillRect(OX - w, OY + dy, w * 2, 1);
      }
      const shown = { ...look, weapon: 'none' as const, shield: 'none' as const, top: 'none' as const, mid: 'none' as const, low: 'none' as const };
      pg.drawImage(figureSprite(shown, 'idle', frameAt('idle', now, 'none'), turn), 0, 0);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    const finish = (): void => {
      const name = sanitizeName(nameInput.value);
      if (!name) {
        error.textContent = 'Bitte einen Namen mit 2–16 Buchstaben oder Ziffern eingeben.';
        nameInput.focus();
        return;
      }
      cancelAnimationFrame(raf);
      root.remove();
      // Ausrüstung bleibt beim Neuanlegen erhalten, sonst Holzknüppel
      resolve({ name, look: sanitizeLook(look) });
    };
    root.querySelector('#create-go')!.addEventListener('click', finish);
    root.querySelector('#create-back')?.addEventListener('click', () => {
      cancelAnimationFrame(raf);
      root.remove();
      resolve(null);
    });
    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finish();
    });
    nameInput.focus();
  });
}
