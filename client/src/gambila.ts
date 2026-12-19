// Die Währung in der Oberfläche: das Zeichen (G mit zwei Strichen in der Mitte) und Beträge.

import { CURRENCY, formatGambila } from '../../shared/src/index.js';
import { iconFor } from './figure/icons.js';

const SVG = 'http://www.w3.org/2000/svg';

/** Das Gambila-Zeichen als kleines Bild in Textfarbe (passt sich der Schriftgröße an). */
export function gambilaSign(): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 14 16');
  s.setAttribute('class', 'gambila-sign');
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', CURRENCY);
  const path = document.createElementNS(SVG, 'path');
  // Bogen des G (oben rechts offen) und die beiden Striche durch die Mitte
  path.setAttribute('d', 'M11.2 3.6 A5.4 5.4 0 1 0 12.4 10.4 M5.4 6.6 H13 M5.4 9.6 H13');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2');
  path.setAttribute('stroke-linecap', 'round');
  s.append(path);
  return s;
}

/** Die Münze als kleines Pixelbild (eigene Leinwand). */
export function coinCanvas(cls = 'coin'): HTMLCanvasElement {
  const src = iconFor('gambila', { shape: 'coin' });
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d')!.drawImage(src, 0, 0);
  c.className = cls;
  return c;
}

/** Betrag mit Zeichen, z. B. „1.234 ₲“ – als Element für die Oberfläche. */
export function gambilaAmount(n: number, cls = 'gambila'): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = cls;
  el.append(document.createTextNode(formatGambila(n)), gambilaSign());
  el.title = `${formatGambila(n)} ${CURRENCY}`;
  return el;
}
