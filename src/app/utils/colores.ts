const BASE: Record<string, string> = {
  negro: '#111111', blanco: '#ffffff', gris: '#9ca3af', plomo: '#9ca3af', plateado: '#c0c0c0',
  dorado: '#d4a017', rojo: '#dc2626', azul: '#2563eb', verde: '#16a34a', amarillo: '#facc15',
  naranja: '#f97316', anaranjado: '#f97316', rosado: '#f472b6', rosa: '#f472b6', fucsia: '#d946ef',
  morado: '#7c3aed', violeta: '#8b5cf6', lila: '#c4b5fd', lavanda: '#c4b5fd', beige: '#d6c3a5',
  cafe: '#7b4a2b', marron: '#7b4a2b', chocolate: '#5a3825', celeste: '#7dd3fc', turquesa: '#14b8a6',
  aqua: '#22d3ee', cian: '#06b6d4', vino: '#7f1d1d', guinda: '#7f1d1d', granate: '#7f1d1d',
  burdeos: '#7f1d1d', crema: '#f5ecd7', hueso: '#f5f0e1', marfil: '#fffff0', mostaza: '#d4a017',
  oliva: '#6b7a2a', militar: '#4b5320', menta: '#86efac', coral: '#fb7185', salmon: '#fda4af',
  terracota: '#c2603a', mamey: '#f4a261', durazno: '#ffcba4', limon: '#d9f24a', khaki: '#c3b091',
  caqui: '#c3b091', jean: '#3b5b8c', denim: '#3b5b8c', marino: '#1e3a8a', petroleo: '#155e75',
};

function quitarTildes(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function aHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s * 100, l * 100];
}

/** Devuelve un color CSS para un nombre como "verde oscuro", "azul claro", "rosado pastel"; '' si no lo entiende. */
export function colorCss(nombre: string): string {
  const palabras = quitarTildes(nombre).split(/[\s/,-]+/).filter(Boolean);
  const base = palabras.find((p) => BASE[p]);
  if (!base) return '';
  const hex = BASE[base];
  const mods = palabras.filter((p) => p !== base);
  if (!mods.length) return hex;

  const neutro = ['negro', 'blanco', 'gris', 'plomo', 'plateado'].includes(base);
  let [h, s, l] = aHsl(hex);
  for (const m of mods) {
    if (m === 'oscuro' || m === 'oscura') l = Math.max(10, l - 18);
    else if (m === 'claro' || m === 'clara') l = Math.min(85, l + 20);
    else if (m === 'pastel' || m === 'bebe') { l = 82; if (!neutro) s = Math.min(s, 70); }
    else if (m === 'neon' || m === 'fluorescente') { if (!neutro) { s = 100; l = 52; } }
    else if (m === 'intenso' || m === 'fuerte' || m === 'vivo') { if (!neutro) s = Math.min(100, s + 20); }
    else if (m === 'apagado' || m === 'suave') s = Math.max(0, s - 30);
  }
  return `hsl(${Math.round(h)} ${Math.round(s)}% ${Math.round(l)}%)`;
}