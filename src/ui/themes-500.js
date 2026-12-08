// 600 teman genererade från 120 inspirationskällor (väder, vatten, gamla och nya OS, Amiga, Commodore,
// Mario, Nintendo, Zelda, Sega, demoscenen, Benefactor, retro, modern, kodeditorer och svenska årstider, högtider och säsonger).
// Varje källa ger fem varianter: Ljus, Mörk, Neon, Pastell och Kontrast. Färgerna räknas ut från
// källans accentfärg, så varianterna hänger ihop med varandra.

const FONTS = {
  sys: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  mono: '"Cascadia Mono", "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace',
  serif: '"Source Serif 4", Georgia, "Times New Roman", serif',
  mac: '-apple-system, "SF Pro Text", "Helvetica Neue", "Lucida Grande", system-ui, sans-serif',
  win: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
  tahoma: 'Tahoma, Verdana, "Segoe UI", sans-serif',
  mssans: '"MS Sans Serif", "Microsoft Sans Serif", Tahoma, Arial, sans-serif',
  round: 'Nunito, "Trebuchet MS", Verdana, sans-serif',
  crt: '"Courier New", Courier, monospace',
  geo: 'Verdana, "DejaVu Sans", Geneva, sans-serif',
};

// [id, namn, grupp, accentfärg, ram, typsnitt, hörnradie]
const SEEDS = [
  // Väder
  ['sol', 'Sol', 'Väder', '#ffb703', 'modern', 'sys', '12px'],
  ['regn', 'Regn', 'Väder', '#4a7fb5', 'modern', 'sys', '8px'],
  ['sno', 'Snö', 'Väder', '#8fd3ff', 'flat', 'win', '10px'],
  ['aska', 'Åska', 'Väder', '#7b61ff', 'modern', 'sys', '6px'],
  ['dimma', 'Dimma', 'Väder', '#9aa5b1', 'flat', 'sys', '4px'],
  ['storm', 'Storm', 'Väder', '#2d6a8f', 'modern', 'sys', '6px'],
  ['regnbage', 'Regnbåge', 'Väder', '#ff6b9d', 'modern', 'round', '14px'],
  // Vind och vatten
  ['passat', 'Passat', 'Vind & vatten', '#2a9d8f', 'modern', 'sys', '12px'],
  ['hav', 'Hav', 'Vind & vatten', '#0077b6', 'modern', 'sys', '10px'],
  ['sjo', 'Sjö', 'Vind & vatten', '#48cae4', 'flat', 'sys', '8px'],
  ['korall', 'Korall', 'Vind & vatten', '#ff7f6e', 'modern', 'round', '14px'],
  ['dy', 'Djuphav', 'Vind & vatten', '#03045e', 'modern', 'sys', '6px'],
  ['vagor', 'Vågor', 'Vind & vatten', '#00b4d8', 'glass', 'sys', '12px'],
  // Gamla OS
  ['win31', 'Windows 3.1', 'Gamla OS', '#000080', 'win31', 'mssans', '0px'],
  ['win95', 'Windows 95', 'Gamla OS', '#000080', 'win95', 'mssans', '0px'],
  ['nt4', 'Windows NT 4', 'Gamla OS', '#0a246a', 'win95', 'mssans', '0px'],
  ['os2', 'OS/2 Warp', 'Gamla OS', '#1e4fa3', 'win95', 'mssans', '0px'],
  ['beos', 'BeOS', 'Gamla OS', '#ffcc00', 'flat', 'sys', '2px'],
  ['next', 'NeXTSTEP', 'Gamla OS', '#3c3c3c', 'metal', 'sys', '4px'],
  ['mac8', 'Mac OS 8 Platinum', 'Gamla OS', '#7d8fb3', 'aqua', 'mac', '4px'],
  ['cpm', 'CP/M', 'Gamla OS', '#00aa00', 'crt', 'crt', '0px'],
  // Nya OS
  ['win11', 'Windows 11 Mica', 'Nya OS', '#0067c0', 'flat', 'win', '8px'],
  ['tahoe', 'macOS Tahoe Glass', 'Nya OS', '#0a84ff', 'macmodern', 'mac', '10px'],
  ['ios26', 'iOS 26 Liquid', 'Nya OS', '#007aff', 'macmodern', 'mac', '16px'],
  ['materialyou', 'Material You', 'Nya OS', '#6750a4', 'flat', 'win', '16px'],
  ['yaru', 'Ubuntu Yaru', 'Nya OS', '#e95420', 'adwaita', 'sys', '8px'],
  ['adwaita', 'GNOME Adwaita', 'Nya OS', '#3584e4', 'adwaita', 'sys', '8px'],
  ['fedora', 'Fedora Blå', 'Nya OS', '#3c6eb4', 'adwaita', 'sys', '6px'],
  ['chromeos', 'ChromeOS', 'Nya OS', '#1a73e8', 'flat', 'sys', '10px'],
  // Amiga
  ['wb13', 'Workbench 1.3', 'Amiga', '#5a7dd1', 'metal', 'mssans', '0px'],
  ['wb20', 'Workbench 2.0', 'Amiga', '#0055aa', 'metal', 'mssans', '0px'],
  ['wb31', 'Workbench 3.1', 'Amiga', '#ff8800', 'metal', 'mssans', '0px'],
  ['boing', 'Boing Ball', 'Amiga', '#ff3c3c', 'metal', 'mssans', '0px'],
  ['dpaint', 'Deluxe Paint', 'Amiga', '#9b59b6', 'metal', 'mssans', '0px'],
  ['magicpink', 'Amiga Magic Pink', 'Amiga', '#ff69b4', 'metal', 'mssans', '4px'],
  // Commodore
  ['c64', 'C64 Blå', 'Commodore', '#a0a0ff', 'crt', 'crt', '0px'],
  ['vic20', 'VIC-20', 'Commodore', '#c9a66b', 'crt', 'crt', '0px'],
  ['c128', 'C128 Grön', 'Commodore', '#33ff66', 'crt', 'crt', '0px'],
  ['pet', 'PET Bärnsten', 'Commodore', '#ffb000', 'crt', 'crt', '0px'],
  // Mario
  ['mushroom', 'Svampriket', 'Mario', '#e52521', 'modern', 'round', '14px'],
  ['world11', 'Värld 1-1', 'Mario', '#5c94fc', 'modern', 'round', '14px'],
  ['koopa', 'Koopaskal', 'Mario', '#00a651', 'modern', 'round', '12px'],
  ['superstar', 'Superstjärna', 'Mario', '#ffd700', 'modern', 'round', '16px'],
  ['warppipe', 'Warp-röret', 'Mario', '#00a650', 'modern', 'round', '6px'],
  ['peach', 'Prinsessan', 'Mario', '#ff8fb1', 'modern', 'round', '18px'],
  // Nintendo
  ['gbdmg', 'Game Boy', 'Nintendo', '#8bac0f', 'crt', 'crt', '0px'],
  ['nes', 'NES Grå', 'Nintendo', '#8c8c8c', 'metal', 'mssans', '0px'],
  ['vboy', 'Virtual Boy', 'Nintendo', '#ff1a1a', 'crt', 'crt', '0px'],
  ['switch', 'Switch Neon', 'Nintendo', '#00c3ff', 'modern', 'sys', '16px'],
  ['famicom', 'Famicom', 'Nintendo', '#d50000', 'metal', 'mssans', '2px'],
  ['snes', 'SNES Lila', 'Nintendo', '#7c5cbf', 'modern', 'sys', '10px'],
  // Zelda
  ['hyrule', 'Hyrule Fält', 'Zelda', '#4caf50', 'modern', 'serif', '10px'],
  ['triforce', 'Triforce', 'Zelda', '#f5c518', 'modern', 'serif', '8px'],
  ['majora', 'Majoras Mask', 'Zelda', '#5b3c88', 'modern', 'serif', '8px'],
  ['hylian', 'Hyliansk Blå', 'Zelda', '#3b82c4', 'modern', 'serif', '10px'],
  ['mastersword', 'Mastersword', 'Zelda', '#c0c8d8', 'metal', 'serif', '4px'],
  ['sheikah', 'Sheikah', 'Zelda', '#3a86ff', 'glass', 'sys', '12px'],
  // Sega
  ['megadrive', 'Mega Drive', 'Sega', '#e53935', 'modern', 'sys', '4px'],
  ['genesis', 'Genesis Blå', 'Sega', '#0a3d91', 'modern', 'sys', '4px'],
  ['dreamcast', 'Dreamcast', 'Sega', '#ff6a00', 'modern', 'sys', '14px'],
  ['saturn', 'Saturn', 'Sega', '#1a237e', 'modern', 'sys', '6px'],
  // Demoscenen och spelstudior
  ['battlefield', 'Battlefield Natt', 'DICE', '#c0a060', 'modern', 'sys', '4px'],
  ['pinball', 'Pinball Dream', 'DICE', '#ffcc00', 'modern', 'round', '12px'],
  ['demoscene', 'Demoscen', 'Demoscen', '#ff00ff', 'crt', 'crt', '0px'],
  ['worms', 'Worms', 'Demoscen', '#ff5722', 'modern', 'round', '14px'],
  // Benefactor
  ['bgold', 'Benefactor Guld', 'Benefactor', '#d4a017', 'metal', 'serif', '4px'],
  ['bblue', 'Benefactor Blå', 'Benefactor', '#2c5c9e', 'metal', 'mssans', '2px'],
  ['blava', 'Benefactor Lava', 'Benefactor', '#ff5722', 'metal', 'mssans', '2px'],
  // Retro och stil
  ['synthwave', 'Synthwave 84', 'Retro', '#ff2a6d', 'modern', 'sys', '4px'],
  ['vapor', 'Vaporwave', 'Retro', '#ff71ce', 'modern', 'round', '18px'],
  ['y2k', 'Y2K Krom', 'Retro', '#8fa3b8', 'aqua', 'sys', '8px'],
  ['bauhaus', 'Bauhaus', 'Retro', '#e63946', 'flat', 'sys', '0px'],
  ['artdeco', 'Art Deco', 'Retro', '#c9a227', 'flat', 'serif', '2px'],
  ['brutal', 'Brutalism', 'Retro', '#ffe600', 'flat', 'mono', '0px'],
  // Modern
  ['aurora', 'Aurora', 'Modern', '#7c3aed', 'glass', 'sys', '16px'],
  ['glacier', 'Glaciär', 'Modern', '#60a5fa', 'glass', 'sys', '14px'],
  ['lava', 'Lava', 'Modern', '#f97316', 'modern', 'sys', '10px'],
  ['forest', 'Skogsgrön', 'Modern', '#22c55e', 'modern', 'sys', '10px'],
  ['sakura', 'Sakura', 'Modern', '#f472b6', 'modern', 'round', '16px'],
  ['nebula', 'Nebulosa', 'Modern', '#8b5cf6', 'glass', 'sys', '16px'],
  ['oceandeep', 'Djuphavsvatten', 'Modern', '#0ea5e9', 'glass', 'sys', '12px'],
  // Kodeditorer
  ['dracula', 'Dracula', 'Kodeditorer', '#bd93f9', 'modern', 'mono', '6px'],
  ['nord', 'Nord', 'Kodeditorer', '#88c0d0', 'modern', 'mono', '6px'],
  ['gruvbox', 'Gruvbox', 'Kodeditorer', '#fabd2f', 'modern', 'mono', '4px'],
  ['solarized', 'Solarized', 'Kodeditorer', '#268bd2', 'modern', 'mono', '4px'],
  ['catppuccin', 'Catppuccin', 'Kodeditorer', '#cba6f7', 'modern', 'sys', '12px'],
  ['tokyonight', 'Tokyo Night', 'Kodeditorer', '#7aa2f7', 'modern', 'sys', '10px'],
  ['rosepine', 'Rosé Pine', 'Kodeditorer', '#ebbcba', 'modern', 'serif', '10px'],
  ['monokai', 'Monokai', 'Kodeditorer', '#a6e22e', 'modern', 'mono', '4px'],
  // Terminaler
  ['matrix', 'Matrix', 'Terminal', '#00ff41', 'crt', 'crt', '0px'],
  ['amber', 'Bärnsten Terminal', 'Terminal', '#ffb000', 'crt', 'crt', '0px'],
  ['phosphor', 'Fosfor', 'Terminal', '#33ff33', 'crt', 'crt', '0px'],
  ['ibm3278', 'IBM 3278', 'Terminal', '#55ff55', 'crt', 'crt', '0px'],
  ['hackerblue', 'Hacker Blå', 'Terminal', '#38bdf8', 'crt', 'crt', '0px'],
  // Svenskt
  ['midsommar', 'Midsommar', 'Svenskt', '#f4c430', 'modern', 'sys', '12px'],
  ['lucia', 'Lucia', 'Svenskt', '#f5c542', 'modern', 'serif', '10px'],
  ['fika', 'Fika', 'Svenskt', '#8b5a2b', 'modern', 'serif', '10px'],
  ['vintersol', 'Vintersol', 'Svenskt', '#8fb8de', 'glass', 'sys', '12px'],
  ['falu', 'Falurött', 'Svenskt', '#b22222', 'modern', 'serif', '6px'],
  ['gotland', 'Gotland', 'Svenskt', '#5b7c99', 'modern', 'sys', '8px'],
  // Högtider och säsonger
  ['jul', 'Jul', 'Högtider', '#c8102e', 'modern', 'round', '12px'],
  ['julgran', 'Julgran', 'Högtider', '#1f7a3a', 'modern', 'round', '12px'],
  ['nyar', 'Nyår', 'Högtider', '#d4af37', 'glass', 'sys', '10px'],
  ['pask', 'Påsk', 'Högtider', '#f7c948', 'modern', 'round', '14px'],
  ['pasktulpan', 'Påsktulpan', 'Högtider', '#ff8fab', 'modern', 'round', '14px'],
  ['valborg', 'Valborg', 'Högtider', '#ff7a00', 'modern', 'sys', '8px'],
  ['sankthans', 'Sankt Hans', 'Högtider', '#ffb703', 'glass', 'sys', '12px'],
  ['halloween', 'Halloween', 'Högtider', '#ff6a00', 'modern', 'mono', '4px'],
  ['spokhus', 'Spökhus', 'Högtider', '#7fff00', 'win95', 'crt', '0px'],
  ['fladdermus', 'Fladdermus', 'Högtider', '#7b2cbf', 'modern', 'sys', '6px'],
  ['valentin', 'Alla hjärtans dag', 'Högtider', '#e63946', 'modern', 'round', '16px'],
  ['karneval', 'Karneval', 'Högtider', '#ff3da8', 'modern', 'round', '14px'],
  ['tacksagelse', 'Tacksägelse', 'Högtider', '#a0522d', 'flat', 'serif', '6px'],
  ['host', 'Höst', 'Högtider', '#b5651d', 'flat', 'serif', '8px'],
  ['vinter', 'Vinter', 'Högtider', '#9fd8ef', 'glass', 'sys', '12px'],
  ['var', 'Vår', 'Högtider', '#8bc34a', 'flat', 'round', '12px'],
  ['sommarlov', 'Sommarlov', 'Högtider', '#ffa62b', 'modern', 'round', '14px'],
  ['skolstart', 'Skolstart', 'Högtider', '#2e86ab', 'modern', 'sys', '8px'],
  ['fodelsedag', 'Födelsedag', 'Högtider', '#ff5fa2', 'modern', 'round', '16px'],
  ['tomtenisse', 'Tomtenisse', 'Högtider', '#d62828', 'win31', 'mssans', '0px'],
];

const MODES = ['Ljus', 'Mörk', 'Neon', 'Pastell', 'Kontrast'];
const GROUP_ORDER = [...new Set(SEEDS.map((s) => s[2]))];

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0; const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s * 100, l * 100];
}
function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(100, s)) / 100; l = Math.max(0, Math.min(100, l)) / 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}

function variant(seed, mode) {
  const [id, name, group, accent, chrome, fontKey, radius] = seed;
  const [h, s] = rgbToHsl(hexToRgb(accent));
  const F = FONTS[fontKey] || FONTS.sys;
  const base = { font: F, fontList: F, fontMsg: fontKey === 'crt' ? FONTS.crt : F, radius, size: '13px', mradius: '22px' };
  const sat = Math.max(s, 35);
  let dark, v;
  if (mode === 'Ljus') {
    dark = false;
    v = {
      bg: hslToHex(h, sat * 0.35, 96), fg: hslToHex(h, 25, 14), muted: hslToHex(h, 15, 40), border: hslToHex(h, sat * 0.3, 82),
      accent, accentFg: '#ffffff', side: hslToHex(h, sat * 0.3, 92), sideFg: hslToHex(h, 25, 16),
      sideSel: hslToHex(h, sat * 0.6, 84), sideSelFg: hslToHex(h, 50, 16),
      list: '#ffffff', listAlt: hslToHex(h, sat * 0.2, 98), listFg: hslToHex(h, 25, 14),
      sel: hslToHex(h, sat * 0.5, 88), selFg: hslToHex(h, 25, 14), selIn: hslToHex(h, sat * 0.2, 90), hover: hslToHex(h, sat * 0.3, 96),
      read: '#ffffff', readFg: hslToHex(h, 25, 14), hdr: hslToHex(h, sat * 0.2, 97),
      tb: hslToHex(h, sat * 0.35, 96), tbFg: hslToHex(h, 25, 14), title: hslToHex(h, sat * 0.3, 92), titleFg: hslToHex(h, 25, 14), titleIn: hslToHex(h, sat * 0.3, 94),
      btn: '#ffffff', btnFg: hslToHex(h, 25, 14), btnBorder: hslToHex(h, sat * 0.3, 78), input: '#ffffff', inputFg: hslToHex(h, 25, 14),
      colhead: hslToHex(h, sat * 0.2, 96), colheadFg: hslToHex(h, 15, 40), unread: hslToHex(h, 30, 10), flag: '#e11d48',
      link: accent, star: hslToHex(h + 35, 85, 50), menu: '#ffffff', menuFg: hslToHex(h, 25, 14), pill: hslToHex(h, sat * 0.3, 93),
    };
  } else if (mode === 'Mörk') {
    dark = true;
    v = {
      bg: hslToHex(h, sat * 0.3, 8), fg: hslToHex(h, 20, 92), muted: hslToHex(h, 15, 62), border: hslToHex(h, sat * 0.3, 20),
      accent: hslToHex(h, sat, 66), accentFg: hslToHex(h, 50, 8), side: hslToHex(h, sat * 0.3, 11), sideFg: hslToHex(h, 20, 88),
      sideSel: hslToHex(h, sat * 0.5, 22), sideSelFg: '#ffffff',
      list: hslToHex(h, sat * 0.25, 12), listAlt: hslToHex(h, sat * 0.25, 14), listFg: hslToHex(h, 20, 92),
      sel: hslToHex(h, sat * 0.6, 24), selFg: '#ffffff', selIn: hslToHex(h, sat * 0.25, 18), hover: hslToHex(h, sat * 0.3, 16),
      read: hslToHex(h, sat * 0.25, 12), readFg: hslToHex(h, 20, 92), hdr: hslToHex(h, sat * 0.25, 12),
      tb: hslToHex(h, sat * 0.3, 8), tbFg: hslToHex(h, 20, 92), title: hslToHex(h, sat * 0.3, 11), titleFg: hslToHex(h, 20, 92), titleIn: hslToHex(h, sat * 0.3, 9),
      btn: hslToHex(h, sat * 0.3, 16), btnFg: hslToHex(h, 20, 92), btnBorder: hslToHex(h, sat * 0.3, 26), input: hslToHex(h, sat * 0.3, 6), inputFg: hslToHex(h, 20, 92),
      colhead: hslToHex(h, sat * 0.3, 11), colheadFg: hslToHex(h, 15, 62), unread: '#ffffff', flag: hslToHex(h + 150, 90, 66),
      link: hslToHex(h, sat, 78), star: hslToHex(h + 35, 90, 62), menu: hslToHex(h, sat * 0.3, 14), menuFg: hslToHex(h, 20, 92), pill: hslToHex(h, sat * 0.3, 16),
    };
  } else if (mode === 'Neon') {
    dark = true;
    const a2 = hslToHex(h + 150, 100, 60);
    v = {
      bg: hslToHex(h, 80, 4), fg: '#f4f4ff', muted: hslToHex(h, 60, 70), border: hslToHex(h, 100, 35),
      accent: hslToHex(h, 100, 58), accentFg: '#000000', side: hslToHex(h, 80, 7), sideFg: '#eef0ff',
      sideSel: hslToHex(h, 100, 16), sideSelFg: hslToHex(h, 100, 85),
      list: hslToHex(h, 70, 6), listAlt: hslToHex(h, 70, 8), listFg: '#f4f4ff',
      sel: hslToHex(h, 100, 20), selFg: '#ffffff', selIn: hslToHex(h, 80, 12), hover: hslToHex(h, 80, 10),
      read: hslToHex(h, 70, 6), readFg: '#f4f4ff', hdr: hslToHex(h, 70, 6),
      tb: hslToHex(h, 80, 4), tbFg: '#f4f4ff', title: hslToHex(h, 80, 7), titleFg: hslToHex(h, 100, 80), titleIn: hslToHex(h, 80, 5),
      btn: hslToHex(h, 80, 10), btnFg: '#f4f4ff', btnBorder: hslToHex(h, 100, 40), input: hslToHex(h, 80, 4), inputFg: '#f4f4ff',
      colhead: hslToHex(h, 80, 6), colheadFg: hslToHex(h, 100, 75), unread: '#ffffff', flag: a2,
      link: a2, star: a2, menu: hslToHex(h, 80, 8), menuFg: '#f4f4ff', pill: hslToHex(h, 80, 10),
      neon: true,
    };
  } else if (mode === 'Pastell') {
    dark = false;
    v = {
      bg: hslToHex(h, 70, 95), fg: hslToHex(h, 30, 22), muted: hslToHex(h, 20, 45), border: hslToHex(h, 50, 86),
      accent: hslToHex(h, 60, 58), accentFg: '#ffffff', side: hslToHex(h, 70, 92), sideFg: hslToHex(h, 30, 22),
      sideSel: hslToHex(h, 70, 84), sideSelFg: hslToHex(h, 40, 18),
      list: '#fffdfd', listAlt: hslToHex(h, 60, 98), listFg: hslToHex(h, 30, 22),
      sel: hslToHex(h, 70, 88), selFg: hslToHex(h, 30, 22), selIn: hslToHex(h, 60, 92), hover: hslToHex(h, 70, 97),
      read: '#fffdfd', readFg: hslToHex(h, 30, 22), hdr: hslToHex(h, 60, 97),
      tb: hslToHex(h, 70, 95), tbFg: hslToHex(h, 30, 22), title: hslToHex(h, 70, 92), titleFg: hslToHex(h, 30, 22), titleIn: hslToHex(h, 70, 94),
      btn: '#fffdfd', btnFg: hslToHex(h, 30, 22), btnBorder: hslToHex(h, 50, 78), input: '#fffdfd', inputFg: hslToHex(h, 30, 22),
      colhead: hslToHex(h, 60, 96), colheadFg: hslToHex(h, 20, 45), unread: hslToHex(h, 40, 16), flag: hslToHex(h + 180, 60, 50),
      link: hslToHex(h, 60, 45), star: hslToHex(h + 40, 80, 62), menu: '#fffdfd', menuFg: hslToHex(h, 30, 22), pill: hslToHex(h, 70, 90),
    };
  } else {
    dark = true;
    v = {
      bg: '#000000', fg: '#ffffff', muted: '#bbbbbb', border: '#ffffff',
      accent, accentFg: '#000000', side: '#0a0a0a', sideFg: '#ffffff', sideSel: accent, sideSelFg: '#000000',
      list: '#000000', listAlt: '#0c0c0c', listFg: '#ffffff', sel: accent, selFg: '#000000', selIn: '#333333', hover: '#1a1a1a',
      read: '#000000', readFg: '#ffffff', hdr: '#000000',
      tb: '#000000', tbFg: '#ffffff', title: '#000000', titleFg: '#ffffff', titleIn: '#000000',
      btn: '#000000', btnFg: '#ffffff', btnBorder: '#ffffff', input: '#000000', inputFg: '#ffffff',
      colhead: '#000000', colheadFg: '#bbbbbb', unread: '#ffffff', flag: '#ff3366', link: accent, star: '#ffff00',
      menu: '#000000', menuFg: '#ffffff', pill: '#111111',
    };
  }
  return {
    id: `gen-${id}-${mode.toLowerCase()}`,
    name: `${name} – ${mode}`,
    group,
    chrome,
    layout: 'three',
    listStyle: mode === 'Neon' || mode === 'Kontrast' ? 'cards' : 'twoline',
    toolbar: 'icons',
    dark,
    vars: { ...v, ...base },
  };
}

export const THEMES_500 = SEEDS.flatMap((seed) => MODES.map((m) => variant(seed, m)));
export const THEME_GROUPS_500 = GROUP_ORDER;
