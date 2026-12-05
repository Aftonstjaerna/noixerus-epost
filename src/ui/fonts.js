// Typsnitt som följer med appen (från Fontsource, fria licenser) och vanliga systemtypsnitt.
export const BUNDLED = [
  { pkg: 'inter', name: 'Inter', cat: 'sans', weights: [400, 600, 700] },
  { pkg: 'manrope', name: 'Manrope', cat: 'sans', weights: [400, 600, 700] },
  { pkg: 'outfit', name: 'Outfit', cat: 'sans', weights: [400, 600, 700] },
  { pkg: 'plus-jakarta-sans', name: 'Plus Jakarta Sans', cat: 'sans', weights: [400, 600, 700] },
  { pkg: 'figtree', name: 'Figtree', cat: 'sans', weights: [400, 600, 700] },
  { pkg: 'dm-sans', name: 'DM Sans', cat: 'sans', weights: [400, 600, 700] },
  { pkg: 'space-grotesk', name: 'Space Grotesk', cat: 'sans', weights: [400, 600, 700] },
  { pkg: 'sora', name: 'Sora', cat: 'sans', weights: [400, 600, 700] },
  { pkg: 'nunito', name: 'Nunito', cat: 'rund', weights: [400, 600, 700] },
  { pkg: 'quicksand', name: 'Quicksand', cat: 'rund', weights: [400, 600, 700] },
  { pkg: 'comfortaa', name: 'Comfortaa', cat: 'rund', weights: [400, 600, 700] },
  { pkg: 'rubik', name: 'Rubik', cat: 'rund', weights: [400, 600, 700] },
  { pkg: 'poppins', name: 'Poppins', cat: 'sans', weights: [400, 600, 700] },
  { pkg: 'lexend', name: 'Lexend', cat: 'lättläst', weights: [400, 600, 700] },
  { pkg: 'atkinson-hyperlegible', name: 'Atkinson Hyperlegible', cat: 'lättläst', weights: [400, 700] },
  { pkg: 'ibm-plex-sans', name: 'IBM Plex Sans', cat: 'sans', weights: [400, 600, 700] },
  { pkg: 'source-serif-4', name: 'Source Serif 4', cat: 'serif', weights: [400, 600, 700] },
  { pkg: 'merriweather', name: 'Merriweather', cat: 'serif', weights: [400, 700] },
  { pkg: 'lora', name: 'Lora', cat: 'serif', weights: [400, 600, 700] },
  { pkg: 'playfair-display', name: 'Playfair Display', cat: 'serif', weights: [400, 600, 700] },
  { pkg: 'jetbrains-mono', name: 'JetBrains Mono', cat: 'mono', weights: [400, 700] },
  { pkg: 'orbitron', name: 'Orbitron', cat: 'display', weights: [400, 600, 700] },
];

const FALLBACK = { sans: 'system-ui, sans-serif', rund: 'system-ui, sans-serif', lättläst: 'system-ui, sans-serif', serif: 'Georgia, serif', mono: 'monospace', display: 'system-ui, sans-serif' };
export const fontStack = (f) => `"${f.name}", ${FALLBACK[f.cat]}`;

export const SYSTEM_FONTS = {
  android: ['Roboto', 'sans-serif', 'sans-serif-condensed', 'sans-serif-light', 'sans-serif-medium', 'serif', 'monospace', 'Noto Serif', 'casual', 'cursive', 'SamsungOne'],
  windows: ['Segoe UI', 'Segoe UI Variable Text', 'Arial', 'Calibri', 'Cambria', 'Candara', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'Georgia', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Comic Sans MS', 'Cascadia Code', 'Aptos'],
  mac: ['-apple-system', 'Helvetica Neue', 'Avenir Next', 'Avenir', 'Futura', 'Gill Sans', 'Optima', 'Lucida Grande', 'Menlo', 'SF Mono', 'Georgia', 'Palatino', 'Baskerville', 'American Typewriter', 'Didot', 'Rockwell', 'Chalkboard SE'],
};

export const CAT_NAMES = { sans: 'Moderna', rund: 'Rundade', lättläst: 'Extra lättlästa', serif: 'Med serifer', mono: 'Fast bredd', display: 'Rubrik/neon' };

// Visningsnamn för ett lagrat font-family-värde
export function fontLabel(v) {
  if (!v) return 'Temats typsnitt';
  return v.split(',')[0].replace(/["']/g, '').trim();
}
