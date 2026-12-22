import { THEMES_500, THEME_GROUPS_500 } from './themes-500.js';
// Teman. Varje tema har färger (CSS-variabler), en "ram"-familj (chrome) som styr knappar, kanter
// och fönsterlist, samt förslag på layout, listutseende och verktygsfält.
//
// chrome: modern | macmodern | yosemite | aqua | metal | win31 | win95 | winxp | win7 | office2007 |
//         office2010 | flat | gtk2 | adwaita | web98 | web2003 | weblive | netscape | crt

const SYS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const MAC = '-apple-system, "SF Pro Text", "Helvetica Neue", "Lucida Grande", system-ui, sans-serif';
const LUCIDA = '"Lucida Grande", "Lucida Sans Unicode", "Helvetica Neue", Helvetica, Arial, sans-serif';
const SEGOE = '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
const TAHOMA = 'Tahoma, Verdana, "Segoe UI", sans-serif';
const MSSANS = '"MS Sans Serif", "Microsoft Sans Serif", "Pixelated MS Sans Serif", Tahoma, Arial, sans-serif';
const VERDANA = 'Verdana, Tahoma, Arial, sans-serif';
const ARIAL = 'Arial, Helvetica, sans-serif';
const CANTARELL = 'Cantarell, "Noto Sans", "DejaVu Sans", Ubuntu, sans-serif';
const DEJAVU = '"DejaVu Sans", "Bitstream Vera Sans", Verdana, sans-serif';
const MONO = '"Cascadia Mono", "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';
const TIMES = '"Times New Roman", Times, serif';
const SYSTEM31 = '"Fixedsys", "MS Sans Serif", "Microsoft Sans Serif", Arial, sans-serif';

const BASE_LIGHT = {
  bg: '#f5f6f8', fg: '#1f2328', muted: '#6b7280', border: '#d8dce2', accent: '#2563eb', accentFg: '#ffffff',
  side: '#eef0f4', sideFg: '#2b2f36', sideSel: '#dbe4ff', sideSelFg: '#1e3a8a',
  list: '#ffffff', listAlt: '#ffffff', listFg: '#1f2328', sel: '#2563eb', selFg: '#ffffff', selIn: '#dfe5ee', hover: '#f0f3f8',
  read: '#ffffff', readFg: '#1f2328', hdr: '#ffffff',
  tb: '#f5f6f8', tbFg: '#1f2328', title: '#e9ebef', titleFg: '#1f2328', titleIn: '#f1f2f4',
  btn: '#ffffff', btnFg: '#1f2328', btnBorder: '#cfd4dc', input: '#ffffff', inputFg: '#1f2328',
  colhead: '#f3f4f6', colheadFg: '#4b5563', unread: '#111827', flag: '#e11d48', link: '#2563eb',
  radius: '10px', face: '#e6e6e6', hi: '#ffffff', lo: '#a0a0a0', dk: '#404040',
  ic1: 'none', ic2: 'none', star: '#f59e0b', menu: '#ffffff', menuFg: '#1f2328',
  pill: '#e9ecf2', fab: '', fabFg: '', card: '', mradius: '22px',
  font: SYS, fontList: SYS, fontMsg: SYS, size: '13px',
};
const BASE_DARK = {
  ...BASE_LIGHT,
  bg: '#16181d', fg: '#e6e8eb', muted: '#9aa3af', border: '#2b2f37', accent: '#60a5fa', accentFg: '#0b1220',
  side: '#1b1e24', sideFg: '#d5d9e0', sideSel: '#26324a', sideSelFg: '#dbeafe',
  list: '#1d2026', listAlt: '#1d2026', listFg: '#e6e8eb', sel: '#2b4c86', selFg: '#ffffff', selIn: '#2a2f38', hover: '#242830',
  read: '#1d2026', readFg: '#e6e8eb', hdr: '#1d2026',
  tb: '#16181d', tbFg: '#e6e8eb', title: '#121418', titleFg: '#e6e8eb', titleIn: '#16181d',
  btn: '#252932', btnFg: '#e6e8eb', btnBorder: '#353a45', input: '#121418', inputFg: '#e6e8eb',
  colhead: '#1b1e24', colheadFg: '#9aa3af', unread: '#ffffff', flag: '#fb7185', link: '#93c5fd',
  menu: '#22262e', menuFg: '#e6e8eb', star: '#fbbf24', pill: '#252932',
};

const WIN95 = {
  ...BASE_LIGHT, bg: '#c0c0c0', fg: '#000000', muted: '#404040', border: '#808080', accent: '#000080', accentFg: '#ffffff',
  side: '#ffffff', sideFg: '#000000', sideSel: '#000080', sideSelFg: '#ffffff',
  list: '#ffffff', listAlt: '#ffffff', listFg: '#000000', sel: '#000080', selFg: '#ffffff', selIn: '#c0c0c0', hover: '#ffffff',
  read: '#ffffff', readFg: '#000000', hdr: '#c0c0c0',
  tb: '#c0c0c0', tbFg: '#000000', title: 'linear-gradient(90deg,#000080,#1084d0)', titleFg: '#ffffff', titleIn: 'linear-gradient(90deg,#808080,#b5b5b5)',
  btn: '#c0c0c0', btnFg: '#000000', btnBorder: '#000000', input: '#ffffff', inputFg: '#000000',
  colhead: '#c0c0c0', colheadFg: '#000000', unread: '#000000', flag: '#c00000', link: '#0000ee',
  radius: '0px', face: '#c0c0c0', hi: '#ffffff', lo: '#808080', dk: '#000000', ic1: '#ffff80', ic2: '#ffffff', star: '#c00000',
  menu: '#c0c0c0', menuFg: '#000000', font: MSSANS, fontList: MSSANS, fontMsg: '"Courier New", Courier, monospace', size: '12px',
};

const XP = {
  ...BASE_LIGHT, bg: '#ece9d8', fg: '#000000', muted: '#555555', border: '#7f9db9', accent: '#316ac5', accentFg: '#ffffff',
  side: '#ffffff', sideFg: '#000000', sideSel: '#316ac5', sideSelFg: '#ffffff',
  list: '#ffffff', listAlt: '#ffffff', listFg: '#000000', sel: '#316ac5', selFg: '#ffffff', selIn: '#d4d0c8', hover: '#eef3fb',
  read: '#ffffff', readFg: '#000000', hdr: '#ece9d8',
  tb: 'linear-gradient(#fbfbf9,#ece9d8)', tbFg: '#000000', title: 'linear-gradient(#0997ff 0%,#0053ee 8%,#0050ee 40%,#06f 88%,#06f 93%,#005bff 95%,#003dd7 96%,#003dd7)', titleFg: '#ffffff', titleIn: 'linear-gradient(#7a96df,#7a96df)',
  btn: 'linear-gradient(#ffffff,#ece9d8)', btnFg: '#000000', btnBorder: '#003c74', input: '#ffffff', inputFg: '#000000',
  colhead: 'linear-gradient(#ffffff,#ebeadb)', colheadFg: '#000000', unread: '#000000', flag: '#d40000', link: '#0000cc',
  radius: '3px', face: '#ece9d8', hi: '#ffffff', lo: '#aca899', dk: '#716f64', ic1: '#ffd34d', ic2: '#ffffff', star: '#e04010',
  menu: '#ffffff', menuFg: '#000000', font: TAHOMA, fontList: TAHOMA, fontMsg: ARIAL, size: '12px',
};

export const THEMES = [
  // ---------------- Noixerus (moderna standard) ----------------
  { id: 'noix-ljus', name: 'Noixerus Ljus', group: 'Noixerus', chrome: 'modern', layout: 'three', listStyle: 'cards', toolbar: 'icons', vars: { ...BASE_LIGHT, bg: '#eef0f6', side: '#eef0f6', tb: '#eef0f6', title: '#eef0f6', titleIn: '#f2f4f8', fg: '#1b1f2a', listFg: '#1b1f2a', readFg: '#1b1f2a', muted: '#667085', border: '#dde1ea', accent: '#3559e0', link: '#3559e0', sel: '#3559e0', sideSel: '#d9e0fb', sideSelFg: '#1f3798', hover: '#f5f6fa', unread: '#0d1220', pill: '#e1e5ee' } },
  { id: 'noix-mork', name: 'Noixerus Mörk', group: 'Noixerus', chrome: 'modern', layout: 'three', listStyle: 'cards', toolbar: 'icons', dark: true, vars: { ...BASE_DARK, bg: '#11131a', side: '#11131a', tb: '#11131a', title: '#11131a', titleIn: '#11131a', list: '#191c25', listAlt: '#191c25', read: '#191c25', hdr: '#191c25', border: '#2a2f3c', muted: '#98a1b3', accent: '#8ea6ff', accentFg: '#0c1330', link: '#a9bbff', sideSel: '#28325a', sideSelFg: '#e3e9ff', hover: '#20242f', menu: '#222633', btn: '#222633', btnBorder: '#363c4c', input: '#141720', pill: '#222633' } },

  // ---------------- Apple Mail ----------------
  { id: 'apple-sonoma', name: 'Apple Mail – macOS Sonoma', group: 'Apple Mail', chrome: 'macmodern', layout: 'three', listStyle: 'cards', toolbar: 'icons', menubar: false,
    vars: { ...BASE_LIGHT, bg: '#ececec', side: 'rgba(232,232,234,0.92)', sideFg: '#262626', sideSel: '#d4d4d8', sideSelFg: '#111', list: '#ffffff', sel: '#0a64d6', selIn: '#dcdcdc', title: '#e9e9ea', titleIn: '#f4f4f4', tb: '#f6f6f6', accent: '#0a64d6', link: '#0a64d6', border: '#d9d9d9', font: MAC, fontList: MAC, fontMsg: MAC, radius: '7px', colhead: '#f6f6f6' } },
  { id: 'apple-sonoma-dark', name: 'Apple Mail – macOS Sonoma mörk', group: 'Apple Mail', chrome: 'macmodern', layout: 'three', listStyle: 'cards', toolbar: 'icons', dark: true,
    vars: { ...BASE_DARK, bg: '#1e1e1e', side: '#2a2a2c', sideFg: '#e5e5e7', sideSel: '#3a3a3c', sideSelFg: '#fff', list: '#1e1e1e', listAlt: '#1e1e1e', sel: '#0a64d6', selIn: '#3a3a3c', title: '#2c2c2e', titleIn: '#262628', tb: '#2c2c2e', read: '#1e1e1e', hdr: '#1e1e1e', accent: '#0a84ff', link: '#409cff', border: '#3a3a3c', font: MAC, fontList: MAC, fontMsg: MAC, radius: '7px', menu: '#2c2c2e' } },
  { id: 'apple-yosemite', name: 'Apple Mail – OS X Yosemite', group: 'Apple Mail', chrome: 'yosemite', layout: 'three', listStyle: 'cards', toolbar: 'icons',
    vars: { ...BASE_LIGHT, bg: '#ececec', side: '#e3e6ea', sideSel: '#c9d6ea', sideSelFg: '#000', list: '#ffffff', sel: '#2b6fd8', selIn: '#d4d4d4', title: 'linear-gradient(#ebebeb,#d5d5d5)', titleIn: '#f6f6f6', tb: 'linear-gradient(#ebebeb,#d5d5d5)', accent: '#2b6fd8', border: '#c8c8c8', font: '"Helvetica Neue", Helvetica, Arial, sans-serif', fontList: '"Helvetica Neue", Helvetica, Arial, sans-serif', fontMsg: '"Helvetica Neue", Helvetica, sans-serif', radius: '4px', colhead: '#f5f5f5' } },
  { id: 'apple-tiger', name: 'Apple Mail – Mac OS X 10.4 Tiger', group: 'Apple Mail', chrome: 'metal', layout: 'classic', listStyle: 'table', toolbar: 'big', statusbar: true,
    vars: { ...BASE_LIGHT, bg: 'linear-gradient(#cfcfcf,#a9a9a9)', fg: '#000', side: '#d6dde5', sideFg: '#000', sideSel: 'linear-gradient(#6c9fde,#3d74c7)', sideSelFg: '#fff', list: '#ffffff', listAlt: '#edf3fe', sel: '#3875d7', selFg: '#fff', selIn: '#d4d4d4', read: '#ffffff', hdr: '#f0f0f0', title: 'linear-gradient(#d8d8d8,#a8a8a8)', titleFg: '#000', titleIn: 'linear-gradient(#e2e2e2,#c8c8c8)', tb: 'transparent', tbFg: '#000', btn: 'linear-gradient(#fdfdfd,#d3d3d3)', btnBorder: '#7a7a7a', colhead: 'linear-gradient(#ffffff,#dcdcdc)', colheadFg: '#000', border: '#8a8a8a', accent: '#3875d7', font: LUCIDA, fontList: LUCIDA, fontMsg: '"Helvetica", Arial, sans-serif', radius: '5px', size: '12px', ic1: '#8fb3e8', ic2: '#ffffff', menu: '#f4f4f4' } },
  { id: 'apple-jaguar', name: 'Apple Mail – Mac OS X 10.2 Jaguar (Aqua)', group: 'Apple Mail', chrome: 'aqua', layout: 'classic', listStyle: 'table', toolbar: 'big', statusbar: true,
    vars: { ...BASE_LIGHT, bg: 'repeating-linear-gradient(#ececec 0 2px,#f7f7f7 2px 4px)', fg: '#000', side: '#e8eef7', sideFg: '#000', sideSel: '#3d80df', sideSelFg: '#fff', list: '#ffffff', listAlt: '#edf3fe', sel: '#3d80df', selFg: '#fff', selIn: '#d4d4d4', read: '#ffffff', hdr: '#f4f4f4', title: 'repeating-linear-gradient(#e6e6e6 0 2px,#f6f6f6 2px 4px)', titleFg: '#000', titleIn: '#f4f4f4', tb: 'transparent', tbFg: '#000', btn: 'linear-gradient(#e2edfb,#a9c7f0 50%,#8db7ee 51%,#cfe2fb)', btnBorder: '#5a7fb5', colhead: 'linear-gradient(#ffffff,#dcdcdc)', colheadFg: '#000', border: '#9a9a9a', accent: '#3d80df', font: LUCIDA, fontList: LUCIDA, fontMsg: '"Helvetica", Arial, sans-serif', radius: '9px', size: '12px', ic1: '#7fb2f0', ic2: '#ffffff', menu: '#f8f8f8' } },

  // ---------------- Outlook ----------------
  { id: 'outlook-97', name: 'Outlook 97', group: 'Outlook', chrome: 'win95', layout: 'classic', listStyle: 'table', toolbar: 'small', menubar: true, statusbar: true, outlookBar: true,
    vars: { ...WIN95, side: '#808080', sideFg: '#ffffff', sideSel: '#c0c0c0', sideSelFg: '#000000' } },
  { id: 'outlook-express-5', name: 'Outlook Express 5', group: 'Outlook', chrome: 'win95', layout: 'classic', listStyle: 'table', toolbar: 'big', menubar: true, statusbar: true,
    vars: { ...WIN95, title: 'linear-gradient(90deg,#000080,#1084d0)', ic1: '#ffe680', ic2: '#ffffff' } },
  { id: 'outlook-2003', name: 'Outlook 2003', group: 'Outlook', chrome: 'winxp', layout: 'three', listStyle: 'twoline', toolbar: 'small', menubar: true, statusbar: true, outlookBar: true,
    vars: { ...XP, side: 'linear-gradient(90deg,#d6e6fd,#c4daf8)', sideFg: '#000', sideSel: 'linear-gradient(#ffd98a,#ffbb47)', sideSelFg: '#000', tb: 'linear-gradient(#e3efff,#afd2ff)', colhead: 'linear-gradient(#ffffff,#d5e5fb)', hdr: 'linear-gradient(#e3efff,#c1d8f8)', listAlt: '#ffffff', sel: '#ffeba8', selFg: '#000', selIn: '#e1e9f7', border: '#6593cf', accent: '#3a6ec1' } },
  { id: 'outlook-express-6', name: 'Outlook Express 6 (XP)', group: 'Outlook', chrome: 'winxp', layout: 'classic', listStyle: 'table', toolbar: 'big', menubar: true, statusbar: true,
    vars: { ...XP } },
  { id: 'outlook-2007', name: 'Outlook 2007', group: 'Outlook', chrome: 'office2007', layout: 'three', listStyle: 'twoline', toolbar: 'small', menubar: true, statusbar: true, outlookBar: true,
    vars: { ...XP, bg: '#bfdbff', side: 'linear-gradient(90deg,#e4efff,#c9dffd)', sideSel: 'linear-gradient(#fff1b8,#ffd56b)', sideSelFg: '#000', tb: 'linear-gradient(#dbe9fb,#c0d7f5 50%,#b0cdf2 51%,#cfe2f8)', title: 'linear-gradient(#e3edfa,#c5daf4)', titleFg: '#15428b', titleIn: '#dfe8f5', colhead: 'linear-gradient(#ffffff,#e4ecf7)', hdr: '#e7effa', sel: '#c2dcff', selFg: '#000', selIn: '#e1e9f5', border: '#8db2e3', accent: '#15428b', font: SEGOE, fontList: SEGOE, fontMsg: '"Calibri", "Segoe UI", sans-serif', radius: '3px', ic1: '#ffd34d', ic2: '#ffffff' } },
  { id: 'outlook-2010', name: 'Outlook 2010', group: 'Outlook', chrome: 'office2010', layout: 'three', listStyle: 'twoline', toolbar: 'small', statusbar: true,
    vars: { ...BASE_LIGHT, bg: '#e8edf3', side: '#ffffff', sideFg: '#1e395b', sideSel: '#fce8a8', sideSelFg: '#000', list: '#ffffff', sel: '#cde6f7', selFg: '#000', selIn: '#e5e5e5', title: 'linear-gradient(#f4f7fb,#dfe6ef)', titleFg: '#1e395b', titleIn: '#eef1f5', tb: 'linear-gradient(#ffffff,#e3e9f1)', tbFg: '#1e395b', colhead: 'linear-gradient(#ffffff,#eef2f7)', colheadFg: '#1e395b', hdr: '#ffffff', border: '#b6c4d6', accent: '#2a5699', font: SEGOE, fontList: SEGOE, fontMsg: '"Calibri", "Segoe UI", sans-serif', radius: '3px', size: '12px', ic1: '#ffd34d', ic2: '#ffffff' } },
  { id: 'outlook-2016', name: 'Outlook 2016', group: 'Outlook', chrome: 'flat', layout: 'three', listStyle: 'twoline', toolbar: 'small', statusbar: true,
    vars: { ...BASE_LIGHT, bg: '#ffffff', side: '#ffffff', sideFg: '#262626', sideSel: '#cde6f7', sideSelFg: '#000', sel: '#cde6f7', selFg: '#000', selIn: '#e6e6e6', title: '#0072c6', titleFg: '#ffffff', titleIn: '#2a8dd4', tb: '#f3f3f3', tbFg: '#262626', colhead: '#ffffff', border: '#d4d4d4', accent: '#0072c6', link: '#0072c6', font: SEGOE, fontList: SEGOE, fontMsg: '"Calibri", "Segoe UI", sans-serif', radius: '0px', unread: '#0072c6' } },
  { id: 'outlook-365', name: 'Nya Outlook (365)', group: 'Outlook', chrome: 'flat', layout: 'three', listStyle: 'cards', toolbar: 'icons',
    vars: { ...BASE_LIGHT, bg: '#f0f0f0', side: '#f0f0f0', sideSel: '#d6e4f5', sideSelFg: '#0f3a6e', list: '#ffffff', sel: '#cfe4fa', selFg: '#000', selIn: '#e8e8e8', title: '#0f6cbd', titleFg: '#ffffff', titleIn: '#2a7cc7', tb: '#ffffff', border: '#e0e0e0', accent: '#0f6cbd', link: '#0f6cbd', font: SEGOE, fontList: SEGOE, fontMsg: '"Aptos", "Segoe UI", sans-serif', radius: '6px', unread: '#0f6cbd' } },
  { id: 'outlook-365-dark', name: 'Nya Outlook (365) mörk', group: 'Outlook', chrome: 'flat', layout: 'three', listStyle: 'cards', toolbar: 'icons', dark: true,
    vars: { ...BASE_DARK, bg: '#1f1f1f', side: '#1f1f1f', sideSel: '#2b3a4c', list: '#292929', listAlt: '#292929', sel: '#264f78', selIn: '#333', read: '#292929', hdr: '#292929', title: '#0f6cbd', titleFg: '#fff', titleIn: '#1d5a96', tb: '#292929', border: '#3d3d3d', accent: '#479ef5', font: SEGOE, fontList: SEGOE, fontMsg: '"Aptos", "Segoe UI", sans-serif', radius: '6px', unread: '#6cb8f6' } },

  // ---------------- Hotmail ----------------
  { id: 'hotmail-1998', name: 'Hotmail 1998', group: 'Hotmail', chrome: 'web98', layout: 'web', listStyle: 'table', toolbar: 'text', webBanner: true,
    vars: { ...BASE_LIGHT, bg: '#ffffff', fg: '#000000', side: '#3366cc', sideFg: '#ffffff', sideSel: '#ffcc00', sideSelFg: '#000', list: '#ffffff', listAlt: '#eeeeee', listFg: '#000', sel: '#ffffcc', selFg: '#000', selIn: '#eeeeee', hover: '#f5f5ff', read: '#ffffff', hdr: '#ccddff', title: '#3366cc', titleFg: '#fff', titleIn: '#6688cc', tb: '#99ccff', tbFg: '#000', btn: '#dddddd', btnFg: '#000', btnBorder: '#666', colhead: '#3366cc', colheadFg: '#ffffff', border: '#999999', accent: '#3366cc', link: '#0000ff', unread: '#000', font: VERDANA, fontList: VERDANA, fontMsg: TIMES, radius: '0px', size: '12px', ic1: '#ffcc00', ic2: '#fff' } },
  { id: 'hotmail-2003', name: 'MSN Hotmail 2003', group: 'Hotmail', chrome: 'web2003', layout: 'web', listStyle: 'table', toolbar: 'small', webBanner: true,
    vars: { ...BASE_LIGHT, bg: '#ffffff', fg: '#000', side: '#eff3fc', sideFg: '#1c3f94', sideSel: '#fdd779', sideSelFg: '#000', list: '#ffffff', listAlt: '#f3f6fc', sel: '#fff4c8', selFg: '#000', selIn: '#eee', read: '#ffffff', hdr: '#e3ebfa', title: 'linear-gradient(#5a8be6,#2b5fd0)', titleFg: '#fff', titleIn: '#7d9fe0', tb: 'linear-gradient(#f9fbfe,#d9e4f8)', tbFg: '#1c3f94', btn: 'linear-gradient(#fff,#dfe7f6)', btnBorder: '#7f9cd6', colhead: 'linear-gradient(#e9effb,#c9d8f4)', colheadFg: '#1c3f94', border: '#a7bce6', accent: '#2b5fd0', link: '#1c3f94', font: VERDANA, fontList: VERDANA, fontMsg: ARIAL, radius: '2px', size: '11px', ic1: '#ffcc33', ic2: '#fff' } },
  { id: 'hotmail-live', name: 'Windows Live Hotmail 2008', group: 'Hotmail', chrome: 'weblive', layout: 'three', listStyle: 'table', toolbar: 'small', webBanner: true,
    vars: { ...BASE_LIGHT, bg: '#ffffff', side: '#f2f6fb', sideFg: '#1c3a6e', sideSel: '#c5dbf7', sideSelFg: '#000', list: '#ffffff', listAlt: '#ffffff', sel: '#d2e6fb', selFg: '#000', selIn: '#ececec', read: '#ffffff', hdr: '#f5f9fe', title: 'linear-gradient(#2f68b3,#1f4f91)', titleFg: '#fff', titleIn: '#5a83bb', tb: 'linear-gradient(#ffffff,#e6eef9)', tbFg: '#1c3a6e', colhead: '#eef3fa', colheadFg: '#1c3a6e', border: '#b9cde6', accent: '#1f4f91', link: '#0066cc', font: '"Segoe UI", Tahoma, Verdana, sans-serif', fontList: '"Segoe UI", Tahoma, sans-serif', fontMsg: '"Segoe UI", Arial, sans-serif', radius: '3px', size: '12px', ic1: '#ffcc33', ic2: '#fff' } },

  // ---------------- Eudora ----------------
  { id: 'eudora-3', name: 'Eudora 3 (Windows 3.1)', group: 'Eudora', chrome: 'win31', layout: 'mdi', listStyle: 'table', toolbar: 'small', menubar: true, statusbar: false,
    vars: { ...WIN95, bg: '#c0c0c0', title: '#000080', titleIn: '#ffffff', titleFg: '#ffffff', side: '#ffffff', font: SYSTEM31, fontList: '"Courier New", monospace', fontMsg: '"Courier New", Courier, monospace', size: '12px', ic1: '#ffff00', ic2: '#ffffff' } },
  { id: 'eudora-5', name: 'Eudora 5 (Windows 98)', group: 'Eudora', chrome: 'win95', layout: 'mdi', listStyle: 'table', toolbar: 'small', menubar: true, statusbar: true,
    vars: { ...WIN95, bg: '#808080', ic1: '#ffdf60', ic2: '#ffffff' } },
  { id: 'eudora-7', name: 'Eudora 7 (XP)', group: 'Eudora', chrome: 'winxp', layout: 'classic', listStyle: 'table', toolbar: 'small', menubar: true, statusbar: true,
    vars: { ...XP, side: '#ffffff', sideSel: '#316ac5', listAlt: '#ffffff' } },

  // ---------------- Pegasus Mail ----------------
  { id: 'pegasus-2', name: 'Pegasus Mail 2.5 (Windows 3.1)', group: 'Pegasus Mail', chrome: 'win31', layout: 'mdi', listStyle: 'table', toolbar: 'small', menubar: true, statusbar: true, buttonPanel: true,
    vars: { ...WIN95, bg: '#008080', title: '#000080', titleIn: '#ffffff', font: SYSTEM31, fontList: '"Courier New", monospace', fontMsg: '"Courier New", monospace', size: '12px', ic1: '#ffff00', ic2: '#00ffff' } },
  { id: 'pegasus-3', name: 'Pegasus Mail 3.1 (Windows 95)', group: 'Pegasus Mail', chrome: 'win95', layout: 'mdi', listStyle: 'table', toolbar: 'small', menubar: true, statusbar: true, buttonPanel: true,
    vars: { ...WIN95, bg: '#808080', ic1: '#ffff80', ic2: '#80ffff' } },
  { id: 'pegasus-4', name: 'Pegasus Mail 4.4 (XP)', group: 'Pegasus Mail', chrome: 'winxp', layout: 'mdi', listStyle: 'table', toolbar: 'small', menubar: true, statusbar: true, buttonPanel: true,
    vars: { ...XP, bg: '#7d8ea8', listAlt: '#f4f7fb' } },
  { id: 'pegasus-48', name: 'Pegasus Mail 4.8', group: 'Pegasus Mail', chrome: 'win7', layout: 'classic', listStyle: 'table', toolbar: 'small', menubar: true, statusbar: true,
    vars: { ...BASE_LIGHT, bg: '#dfe9f5', side: '#ffffff', sideSel: '#cce8ff', sideSelFg: '#000', list: '#ffffff', listAlt: '#f5f8fc', sel: '#cce8ff', selFg: '#000', selIn: '#e5e5e5', title: 'linear-gradient(#b9d1ea,#a3c1e0)', titleFg: '#000', titleIn: '#d7e4f2', tb: 'linear-gradient(#fafcff,#dde8f4)', colhead: 'linear-gradient(#ffffff,#f1f4f8)', hdr: '#f0f5fb', border: '#a0b4cc', accent: '#3c7fb1', font: SEGOE, fontList: TAHOMA, fontMsg: ARIAL, radius: '3px', size: '12px', ic1: '#ffd34d', ic2: '#ffffff' } },

  // ---------------- Thunderbird ----------------
  { id: 'tb-2', name: 'Thunderbird 2', group: 'Thunderbird', chrome: 'winxp', layout: 'classic', listStyle: 'table', toolbar: 'big', menubar: true, statusbar: true,
    vars: { ...XP, bg: '#ece9d8', tb: 'linear-gradient(#f9f8f3,#e3e0d0)', side: '#ffffff', listAlt: '#ffffff', sel: '#316ac5', ic1: '#7fb7ff', ic2: '#ffffff' } },
  { id: 'tb-3', name: 'Thunderbird 3 (Windows 7)', group: 'Thunderbird', chrome: 'win7', layout: 'classic', listStyle: 'table', toolbar: 'big', menubar: false, statusbar: true, tabs: true,
    vars: { ...BASE_LIGHT, bg: '#cbd9ea', side: '#d6e2f0', sideSel: '#bcd5f2', sideSelFg: '#000', list: '#ffffff', listAlt: '#ffffff', sel: '#3399ff', selIn: '#d9d9d9', title: 'linear-gradient(#bcd2ec,#a6c1e2)', titleFg: '#000', titleIn: '#dbe5f1', tb: 'linear-gradient(#e6eef8,#cbd9ea)', colhead: 'linear-gradient(#ffffff,#eef1f5)', hdr: '#eef3f9', border: '#93a8c3', accent: '#2f6dbd', font: SEGOE, fontList: SEGOE, fontMsg: '"Segoe UI", Arial, sans-serif', radius: '4px', size: '12px', ic1: '#8fbcf0', ic2: '#ffffff' } },
  { id: 'tb-78', name: 'Thunderbird 78', group: 'Thunderbird', chrome: 'flat', layout: 'classic', listStyle: 'table', toolbar: 'icons', statusbar: true, tabs: true,
    vars: { ...BASE_LIGHT, bg: '#f9f9fa', side: '#f2f2f4', sideSel: '#0a84ff', sideSelFg: '#fff', list: '#ffffff', listAlt: '#ffffff', sel: '#0a84ff', selIn: '#e3e3e5', title: '#e3e4e6', titleFg: '#0c0c0d', titleIn: '#ededf0', tb: '#f9f9fa', colhead: '#ffffff', border: '#d7d7db', accent: '#0a84ff', font: SYS, radius: '3px', size: '13px' } },
  { id: 'tb-115', name: 'Thunderbird 115 Supernova', group: 'Thunderbird', chrome: 'modern', layout: 'three', listStyle: 'cards', toolbar: 'icons', statusbar: true, tabs: true,
    vars: { ...BASE_LIGHT, bg: '#f9f9fb', side: '#f0f0f4', sideSel: '#dde7f8', sideSelFg: '#0b3e8c', sel: '#0060df', selIn: '#e0e0e6', title: '#e0e0e6', titleIn: '#ececf0', tb: '#f9f9fb', border: '#d0d0d7', accent: '#0060df', radius: '6px' } },
  { id: 'tb-115-dark', name: 'Thunderbird 115 Supernova mörk', group: 'Thunderbird', chrome: 'modern', layout: 'three', listStyle: 'cards', toolbar: 'icons', statusbar: true, dark: true, tabs: true,
    vars: { ...BASE_DARK, bg: '#18181b', side: '#1f1f23', sideSel: '#2a3550', list: '#232327', listAlt: '#232327', read: '#232327', hdr: '#232327', sel: '#0060df', title: '#111114', tb: '#18181b', accent: '#58a6ff', border: '#38383d', radius: '6px' } },

  // ---------------- Claws Mail ----------------
  { id: 'claws-3', name: 'Claws Mail 3 (GTK2)', group: 'Claws Mail', chrome: 'gtk2', layout: 'classic', listStyle: 'table', toolbar: 'big', menubar: true, statusbar: true,
    vars: { ...BASE_LIGHT, bg: '#edeceb', fg: '#000', side: '#ffffff', sideFg: '#000', sideSel: '#86abd9', sideSelFg: '#fff', list: '#ffffff', listAlt: '#f5f5f5', sel: '#86abd9', selFg: '#fff', selIn: '#d4d4d4', read: '#ffffff', hdr: '#f2f1f0', title: 'linear-gradient(#6d8fc4,#456ea9)', titleFg: '#fff', titleIn: '#9aa9c2', tb: 'linear-gradient(#f7f6f5,#e1dfdc)', btn: 'linear-gradient(#ffffff,#e0dfdc)', btnBorder: '#a19d97', colhead: 'linear-gradient(#fafafa,#e4e2df)', colheadFg: '#000', border: '#a6a29c', accent: '#456ea9', font: DEJAVU, fontList: DEJAVU, fontMsg: '"DejaVu Sans Mono", monospace', radius: '3px', size: '12px', ic1: '#f5d76e', ic2: '#ffffff' } },
  { id: 'claws-4', name: 'Claws Mail 4 (GTK3 Adwaita)', group: 'Claws Mail', chrome: 'adwaita', layout: 'classic', listStyle: 'table', toolbar: 'big', menubar: true, statusbar: true,
    vars: { ...BASE_LIGHT, bg: '#f6f5f4', side: '#ffffff', sideSel: '#3584e4', sideSelFg: '#fff', list: '#ffffff', listAlt: '#fafafa', sel: '#3584e4', selIn: '#dedede', title: '#dfdcd8', titleFg: '#2e3436', titleIn: '#ebe9e6', tb: '#f6f5f4', btn: 'linear-gradient(#f4f2f1,#ebe8e5)', btnBorder: '#cdc7c2', colhead: '#ffffff', border: '#cdc7c2', accent: '#3584e4', font: CANTARELL, fontList: CANTARELL, fontMsg: '"DejaVu Sans Mono", "Source Code Pro", monospace', radius: '5px', size: '13px', ic1: '#f8e45c', ic2: '#ffffff' } },

  // ---------------- Andra klassiker ----------------
  { id: 'netscape-47', name: 'Netscape Messenger 4.7', group: 'Klassiker', chrome: 'netscape', layout: 'classic', listStyle: 'table', toolbar: 'big', menubar: true, statusbar: true,
    vars: { ...WIN95, bg: '#c0c0c0', tb: '#c0c0c0', side: '#ffffff', ic1: '#66cc66', ic2: '#ffffff', fontMsg: TIMES } },
  { id: 'win95-classic', name: 'Windows 95 klassisk', group: 'Klassiker', chrome: 'win95', layout: 'classic', listStyle: 'table', toolbar: 'big', menubar: true, statusbar: true, vars: { ...WIN95 } },
  { id: 'win98-plum', name: 'Windows 98 Plommon', group: 'Klassiker', chrome: 'win95', layout: 'classic', listStyle: 'table', toolbar: 'big', menubar: true, statusbar: true,
    vars: { ...WIN95, bg: '#a89a8c', face: '#a89a8c', tb: '#a89a8c', btn: '#a89a8c', colhead: '#a89a8c', hdr: '#a89a8c', menu: '#a89a8c', hi: '#d3c8bc', lo: '#5f5148', title: 'linear-gradient(90deg,#483e5b,#8f80a8)', sel: '#483e5b', sideSel: '#483e5b', accent: '#483e5b' } },
  { id: 'xp-olive', name: 'Windows XP Olivgrön', group: 'Klassiker', chrome: 'winxp', layout: 'classic', listStyle: 'table', toolbar: 'big', menubar: true, statusbar: true,
    vars: { ...XP, title: 'linear-gradient(#cbd8ac,#97ae68 10%,#8aa35a 60%,#7c9648)', titleIn: '#c4cfa6', sel: '#93a070', sideSel: '#93a070', border: '#a4b97f', accent: '#6f8b3b' } },
  { id: 'xp-silver', name: 'Windows XP Silver', group: 'Klassiker', chrome: 'winxp', layout: 'classic', listStyle: 'table', toolbar: 'big', menubar: true, statusbar: true,
    vars: { ...XP, title: 'linear-gradient(#ffffff,#dcdbe6 15%,#c4c3d4 60%,#b2b1c6)', titleFg: '#000', titleIn: '#e7e7ef', bg: '#e0dfe3', sel: '#b2b4bf', selFg: '#000', sideSel: '#b2b4bf', border: '#a5a4b7', accent: '#6a6b8a' } },
  { id: 'crt-green', name: 'Terminal grön (CRT)', group: 'Klassiker', chrome: 'crt', layout: 'classic', listStyle: 'table', toolbar: 'text', statusbar: true, dark: true,
    vars: { ...BASE_DARK, bg: '#020a02', fg: '#33ff66', muted: '#1f9940', border: '#1f6b30', side: '#031103', sideFg: '#33ff66', sideSel: '#33ff66', sideSelFg: '#020a02', list: '#020a02', listAlt: '#041004', listFg: '#33ff66', sel: '#33ff66', selFg: '#020a02', selIn: '#0c3315', hover: '#062008', read: '#020a02', readFg: '#33ff66', hdr: '#031103', title: '#031103', titleFg: '#33ff66', titleIn: '#020a02', tb: '#020a02', tbFg: '#33ff66', btn: '#020a02', btnFg: '#33ff66', btnBorder: '#33ff66', input: '#020a02', inputFg: '#33ff66', colhead: '#031103', colheadFg: '#33ff66', unread: '#aaffbb', flag: '#ffee55', link: '#88ffaa', accent: '#33ff66', accentFg: '#020a02', radius: '0px', font: MONO, fontList: MONO, fontMsg: MONO, menu: '#031103', menuFg: '#33ff66' } },
  { id: 'crt-amber', name: 'Terminal bärnsten (CRT)', group: 'Klassiker', chrome: 'crt', layout: 'classic', listStyle: 'table', toolbar: 'text', statusbar: true, dark: true,
    vars: { ...BASE_DARK, bg: '#0d0700', fg: '#ffb000', muted: '#a87400', border: '#6b4a00', side: '#140b00', sideFg: '#ffb000', sideSel: '#ffb000', sideSelFg: '#0d0700', list: '#0d0700', listAlt: '#140b00', listFg: '#ffb000', sel: '#ffb000', selFg: '#0d0700', selIn: '#3a2700', hover: '#1f1300', read: '#0d0700', readFg: '#ffb000', hdr: '#140b00', title: '#140b00', titleFg: '#ffb000', titleIn: '#0d0700', tb: '#0d0700', tbFg: '#ffb000', btn: '#0d0700', btnFg: '#ffb000', btnBorder: '#ffb000', input: '#0d0700', inputFg: '#ffb000', colhead: '#140b00', colheadFg: '#ffb000', unread: '#ffd480', flag: '#ff6a00', link: '#ffcc55', accent: '#ffb000', accentFg: '#0d0700', radius: '0px', font: MONO, fontList: MONO, fontMsg: MONO, menu: '#140b00', menuFg: '#ffb000' } },

  // ---------------- Moderna färgteman ----------------
  ...[
    ['nord', 'Nord', true, { bg: '#2e3440', side: '#3b4252', list: '#2e3440', read: '#2e3440', fg: '#eceff4', accent: '#88c0d0', sel: '#4c566a', border: '#434c5e', link: '#88c0d0', unread: '#eceff4', sideSel: '#434c5e', hover: '#3b4252', title: '#242933', tb: '#2e3440', btn: '#3b4252', input: '#3b4252', muted: '#a3adbf', colhead: '#3b4252', menu: '#3b4252' }],
    ['nord-ljus', 'Nord Ljus', false, { bg: '#eceff4', side: '#e5e9f0', list: '#ffffff', fg: '#2e3440', accent: '#5e81ac', sel: '#5e81ac', sideSel: '#d8dee9', sideSelFg: '#2e3440', border: '#d8dee9', link: '#5e81ac', title: '#d8dee9', tb: '#eceff4' }],
    ['dracula', 'Dracula', true, { bg: '#282a36', side: '#21222c', list: '#282a36', read: '#282a36', fg: '#f8f8f2', accent: '#bd93f9', sel: '#44475a', border: '#3b3e4f', link: '#8be9fd', unread: '#ff79c6', sideSel: '#44475a', hover: '#343746', title: '#191a21', tb: '#282a36', btn: '#343746', input: '#21222c', muted: '#a3a8c3', colhead: '#21222c', flag: '#ff5555', menu: '#343746' }],
    ['solarized-ljus', 'Solarized Ljus', false, { bg: '#eee8d5', side: '#eee8d5', list: '#fdf6e3', read: '#fdf6e3', hdr: '#fdf6e3', fg: '#586e75', listFg: '#586e75', readFg: '#586e75', accent: '#268bd2', sel: '#268bd2', sideSel: '#e2dcc6', sideSelFg: '#073642', border: '#ddd6c1', link: '#268bd2', unread: '#073642', title: '#e4ddc8', tb: '#eee8d5', input: '#fdf6e3', colhead: '#eee8d5' }],
    ['solarized-mork', 'Solarized Mörk', true, { bg: '#002b36', side: '#073642', list: '#002b36', read: '#002b36', hdr: '#002b36', fg: '#93a1a1', listFg: '#93a1a1', readFg: '#93a1a1', accent: '#268bd2', sel: '#0f4a5a', sideSel: '#0f4a5a', border: '#0a4050', link: '#2aa198', unread: '#eee8d5', title: '#00212b', tb: '#002b36', btn: '#073642', input: '#073642', colhead: '#073642', menu: '#073642' }],
    ['gruvbox', 'Gruvbox', true, { bg: '#282828', side: '#32302f', list: '#282828', read: '#282828', hdr: '#282828', fg: '#ebdbb2', accent: '#fabd2f', accentFg: '#282828', sel: '#504945', sideSel: '#504945', border: '#3c3836', link: '#83a598', unread: '#fbf1c7', title: '#1d2021', tb: '#282828', btn: '#3c3836', input: '#1d2021', colhead: '#32302f', flag: '#fb4934', menu: '#32302f' }],
    ['catppuccin-mocha', 'Catppuccin Mocha', true, { bg: '#1e1e2e', side: '#181825', list: '#1e1e2e', read: '#1e1e2e', hdr: '#1e1e2e', fg: '#cdd6f4', accent: '#cba6f7', accentFg: '#1e1e2e', sel: '#45475a', sideSel: '#313244', border: '#313244', link: '#89b4fa', unread: '#f5c2e7', title: '#11111b', tb: '#1e1e2e', btn: '#313244', input: '#181825', colhead: '#181825', flag: '#f38ba8', menu: '#313244' }],
    ['catppuccin-latte', 'Catppuccin Latte', false, { bg: '#eff1f5', side: '#e6e9ef', list: '#ffffff', read: '#ffffff', fg: '#4c4f69', accent: '#8839ef', sel: '#8839ef', sideSel: '#dce0e8', sideSelFg: '#4c4f69', border: '#dce0e8', link: '#1e66f5', unread: '#4c4f69', title: '#dce0e8', tb: '#eff1f5', flag: '#d20f39' }],
    ['tokyo-night', 'Tokyo Night', true, { bg: '#1a1b26', side: '#16161e', list: '#1a1b26', read: '#1a1b26', hdr: '#1a1b26', fg: '#c0caf5', accent: '#7aa2f7', sel: '#283457', sideSel: '#283457', border: '#292e42', link: '#7dcfff', unread: '#ffffff', title: '#13131a', tb: '#1a1b26', btn: '#24283b', input: '#16161e', colhead: '#16161e', flag: '#f7768e', menu: '#24283b' }],
    ['monokai', 'Monokai', true, { bg: '#272822', side: '#1e1f1c', list: '#272822', read: '#272822', hdr: '#272822', fg: '#f8f8f2', accent: '#a6e22e', accentFg: '#272822', sel: '#49483e', sideSel: '#49483e', border: '#3e3d32', link: '#66d9ef', unread: '#e6db74', title: '#1e1f1c', tb: '#272822', btn: '#3e3d32', input: '#1e1f1c', colhead: '#1e1f1c', flag: '#f92672', menu: '#3e3d32' }],
    ['one-dark', 'One Dark', true, { bg: '#282c34', side: '#21252b', list: '#282c34', read: '#282c34', hdr: '#282c34', fg: '#abb2bf', accent: '#61afef', sel: '#3e4451', sideSel: '#2c313a', border: '#181a1f', link: '#61afef', unread: '#e5e5e5', title: '#1b1d23', tb: '#21252b', btn: '#2c313a', input: '#1b1d23', colhead: '#21252b', flag: '#e06c75', menu: '#2c313a' }],
    ['github-ljus', 'GitHub Ljus', false, { bg: '#f6f8fa', side: '#f6f8fa', fg: '#1f2328', accent: '#0969da', sel: '#0969da', sideSel: '#ddf4ff', sideSelFg: '#0969da', border: '#d0d7de', link: '#0969da' }],
    ['github-mork', 'GitHub Mörk', true, { bg: '#0d1117', side: '#010409', list: '#0d1117', read: '#0d1117', hdr: '#0d1117', fg: '#e6edf3', accent: '#2f81f7', sel: '#1f6feb', sideSel: '#161b22', border: '#30363d', link: '#2f81f7', title: '#010409', tb: '#0d1117', btn: '#21262d', input: '#010409', colhead: '#161b22', menu: '#161b22' }],
    ['papper', 'Papper (sepia)', false, { bg: '#efe6d2', side: '#e9dfc7', list: '#f8f1e1', read: '#fbf6ea', hdr: '#fbf6ea', fg: '#433422', listFg: '#433422', readFg: '#3b2d1b', accent: '#9c6b30', sel: '#c9a86a', selFg: '#2c2112', sideSel: '#dccba3', sideSelFg: '#2c2112', border: '#d8c9a8', link: '#8a4b0f', unread: '#2c2112', title: '#e3d6b8', tb: '#efe6d2', input: '#fbf6ea', font: 'Georgia, "Iowan Old Style", serif', fontMsg: 'Georgia, "Iowan Old Style", serif', fontList: 'Georgia, serif' }],
    ['hog-kontrast', 'Hög kontrast', true, { bg: '#000000', side: '#000000', list: '#000000', listAlt: '#000000', read: '#000000', hdr: '#000000', fg: '#ffffff', muted: '#ffff00', accent: '#ffff00', accentFg: '#000', sel: '#ffff00', selFg: '#000000', selIn: '#444', sideSel: '#00ffff', sideSelFg: '#000', border: '#ffffff', link: '#00ffff', unread: '#ffffff', title: '#000', tb: '#000', btn: '#000', btnBorder: '#fff', input: '#000', colhead: '#000', menu: '#000', size: '15px' }],
    ['skog', 'Skog', false, { bg: '#eef3ec', side: '#e1ebdd', list: '#ffffff', fg: '#1f2d1c', accent: '#2f7d32', sel: '#2f7d32', sideSel: '#c8dcc1', sideSelFg: '#14320f', border: '#cddcc7', link: '#2f7d32', title: '#d8e5d2', tb: '#eef3ec' }],
    ['hav', 'Hav', false, { bg: '#e8f4f8', side: '#d9ecf3', list: '#ffffff', fg: '#0f2a36', accent: '#0e7490', sel: '#0e7490', sideSel: '#bfe3ee', sideSelFg: '#083344', border: '#c3dee8', link: '#0e7490', title: '#cfe7ef', tb: '#e8f4f8' }],
    ['solnedgang', 'Solnedgång', false, { bg: '#fff3ea', side: '#ffe6d5', list: '#ffffff', fg: '#3b1d12', accent: '#e8590c', sel: '#e8590c', sideSel: '#ffd3b6', sideSelFg: '#5a1f05', border: '#f6d5bf', link: '#c2410c', title: 'linear-gradient(90deg,#ffb38a,#ff8fab)', tb: '#fff3ea', flag: '#be123c' }],
    ['lavendel', 'Lavendel', false, { bg: '#f5f2fb', side: '#ece6f8', list: '#ffffff', fg: '#2a2140', accent: '#7c3aed', sel: '#7c3aed', sideSel: '#ddd0f7', sideSelFg: '#3b1a7a', border: '#e0d7f2', link: '#6d28d9', title: '#e6ddf7', tb: '#f5f2fb' }],
    ['rosa', 'Rosa', false, { bg: '#fff1f5', side: '#ffe4ec', list: '#ffffff', fg: '#3d1424', accent: '#db2777', sel: '#db2777', sideSel: '#fecdd9', sideSelFg: '#6b0f33', border: '#fbd3df', link: '#be185d', title: '#fdd5e2', tb: '#fff1f5' }],
    ['mint', 'Mint', false, { bg: '#ecfbf5', side: '#dcf6eb', list: '#ffffff', fg: '#0f2e24', accent: '#059669', sel: '#059669', sideSel: '#bdeedb', sideSelFg: '#064e3b', border: '#c9eedf', link: '#047857', title: '#cdf1e2', tb: '#ecfbf5' }],
    ['kaffe', 'Kaffe', true, { bg: '#211a16', side: '#1a1411', list: '#261e19', read: '#261e19', hdr: '#261e19', fg: '#eadccf', accent: '#c8915b', accentFg: '#211a16', sel: '#5b3f2a', sideSel: '#3a2a20', border: '#3a2e26', link: '#e0b083', unread: '#fff4e8', title: '#15100d', tb: '#211a16', btn: '#30251f', input: '#1a1411', colhead: '#1a1411', menu: '#30251f' }],
    ['midnatt', 'Midnatt', true, { bg: '#0b1020', side: '#0f1630', list: '#0d1328', read: '#0d1328', hdr: '#0d1328', fg: '#dbe4ff', accent: '#7c9cff', sel: '#26356b', sideSel: '#1c2850', border: '#1d2748', link: '#9fb4ff', unread: '#ffffff', title: '#070b17', tb: '#0b1020', btn: '#141c3a', input: '#070b17', colhead: '#0f1630', menu: '#141c3a' }],
    ['grafit', 'Grafit', true, { bg: '#202124', side: '#26272b', list: '#2a2b2f', read: '#2a2b2f', hdr: '#2a2b2f', fg: '#e8eaed', accent: '#8ab4f8', sel: '#3c4043', sideSel: '#3c4043', border: '#3c4043', link: '#8ab4f8', title: '#17181a', tb: '#202124', btn: '#303134', input: '#17181a', colhead: '#26272b', menu: '#303134' }],
    ['snow', 'Snö', false, { bg: '#fafafa', side: '#ffffff', list: '#ffffff', fg: '#222', accent: '#111111', sel: '#111111', sideSel: '#f0f0f0', sideSelFg: '#000', border: '#ececec', link: '#111', title: '#f4f4f4', tb: '#fafafa', radius: '12px' }],
  ].map(([id, name, dark, v]) => ({ id, name, group: 'Moderna', chrome: 'modern', layout: 'three', listStyle: 'cards', toolbar: 'icons', dark, vars: (() => { const b = dark ? BASE_DARK : BASE_LIGHT; const fg = v.fg || b.fg; return { ...b, listAlt: v.list || b.list, selIn: dark ? '#33373f' : '#e4e7ec', listFg: fg, readFg: fg, sideFg: fg, tbFg: fg, btnFg: fg, inputFg: fg, menuFg: fg, titleFg: fg, read: v.list || b.read, hdr: v.list || b.hdr, ...v }; })() })),
];


// ---------------- Mobil (moderna teman gjorda för telefonen) ----------------
const ONEUI = '"SamsungOne", "Samsung Sans", "SamsungOneUI", Roboto, "Segoe UI", system-ui, sans-serif';
const GSANS = '"Google Sans Text", "Google Sans", Roboto, "Segoe UI", system-ui, sans-serif';
const mob = (id, name, mobile, dark, v) => {
  const b = dark ? BASE_DARK : BASE_LIGHT;
  const fg = v.fg || b.fg;
  return { id, name, group: 'Mobil', chrome: 'modern', layout: 'three', listStyle: 'cards', toolbar: 'icons', dark, mobile,
    vars: { ...b, listFg: fg, readFg: fg, sideFg: fg, tbFg: fg, btnFg: fg, inputFg: fg, menuFg: fg, titleFg: fg, listAlt: v.list || b.list, read: v.list || b.read, hdr: v.list || b.hdr, ...v } };
};
export const MOBILE_THEMES = [
  mob('oneui-ljus', 'Samsung One UI', 'oneui', false, { bg: '#f2f2f5', side: '#f7f7f9', title: '#f2f2f5', tb: '#f2f2f5', list: '#fcfcfc', card: '#fcfcfc', read: '#fcfcfc', hdr: '#fcfcfc', fg: '#111111', muted: '#7b7b80', border: '#e4e4e8', accent: '#3e91ff', sel: '#3e91ff', selIn: '#e9eefb', sideSel: '#e3e8f5', sideSelFg: '#111', unread: '#000000', fab: '#ffffff', fabFg: '#111111', pill: '#e8e8ec', star: '#f2b705', radius: '16px', mradius: '28px', font: ONEUI, fontList: ONEUI, fontMsg: ONEUI, size: '15px' }),
  mob('oneui-mork', 'Samsung One UI mörk', 'oneui', true, { bg: '#000000', side: '#0d0d0f', title: '#000000', tb: '#000000', list: '#17171a', card: '#17171a', read: '#000000', hdr: '#000000', fg: '#f4f4f6', muted: '#9a9aa0', border: '#2a2a2e', accent: '#5aa2ff', sel: '#2a3b5c', selIn: '#22232a', sideSel: '#1f2533', sideSelFg: '#fff', unread: '#ffffff', fab: '#252528', fabFg: '#ffffff', pill: '#1f1f22', input: '#1f1f22', menu: '#1f1f22', btn: '#1f1f22', radius: '16px', mradius: '28px', font: ONEUI, fontList: ONEUI, fontMsg: ONEUI, size: '15px' }),
  mob('material-bla', 'Material You Blå', 'material', false, { bg: '#f6f8fc', side: '#f6f8fc', title: '#f6f8fc', tb: '#f6f8fc', list: '#f6f8fc', card: '#ffffff', read: '#ffffff', hdr: '#ffffff', fg: '#1f1f1f', muted: '#5f6368', border: '#e3e6ea', accent: '#0b57d0', sel: '#0b57d0', selIn: '#d3e3fd', sideSel: '#d3e3fd', sideSelFg: '#041e49', unread: '#1f1f1f', pill: '#e9eef6', fab: '#c2e7ff', fabFg: '#001d35', radius: '16px', mradius: '0px', font: GSANS, fontList: GSANS, fontMsg: GSANS, size: '15px' }),
  mob('material-gron', 'Material You Grön', 'material', false, { bg: '#f5fbf3', side: '#f5fbf3', title: '#f5fbf3', tb: '#f5fbf3', list: '#f5fbf3', card: '#ffffff', read: '#ffffff', hdr: '#ffffff', fg: '#191d18', muted: '#5c6459', border: '#e0e7dc', accent: '#2c6a3f', sel: '#2c6a3f', selIn: '#cdebd0', sideSel: '#cdebd0', sideSelFg: '#0a2112', pill: '#e3ebe0', fab: '#b1f1c0', fabFg: '#00210c', radius: '16px', mradius: '0px', font: GSANS, fontList: GSANS, fontMsg: GSANS, size: '15px' }),
  mob('material-rosa', 'Material You Rosa', 'material', false, { bg: '#fff8f8', side: '#fff8f8', title: '#fff8f8', tb: '#fff8f8', list: '#fff8f8', card: '#ffffff', read: '#ffffff', hdr: '#ffffff', fg: '#22191b', muted: '#6d5c60', border: '#f0e0e3', accent: '#9c4065', sel: '#9c4065', selIn: '#ffd9e3', sideSel: '#ffd9e3', sideSelFg: '#3e0021', pill: '#f7e6ea', fab: '#ffd9e3', fabFg: '#3e0021', radius: '16px', mradius: '0px', font: GSANS, fontList: GSANS, fontMsg: GSANS, size: '15px' }),
  mob('material-lila-mork', 'Material You Lila mörk', 'material', true, { bg: '#141218', side: '#1d1b20', title: '#141218', tb: '#141218', list: '#141218', card: '#211f26', read: '#141218', hdr: '#141218', fg: '#e6e0e9', muted: '#cac4d0', border: '#2b2930', accent: '#d0bcff', accentFg: '#381e72', sel: '#4f378b', selIn: '#2b2930', sideSel: '#4a4458', sideSelFg: '#e8def8', unread: '#ffffff', pill: '#2b2930', input: '#2b2930', menu: '#2b2930', btn: '#2b2930', fab: '#4f378b', fabFg: '#eaddff', radius: '16px', mradius: '0px', font: GSANS, fontList: GSANS, fontMsg: GSANS, size: '15px' }),
  mob('ios-ljus', 'iOS Mail', 'ios', false, { bg: '#ffffff', side: '#f2f2f7', title: '#ffffff', tb: '#f9f9f9', list: '#ffffff', card: '#ffffff', fg: '#000000', muted: '#8a8a8e', border: '#d8d8dc', accent: '#007aff', sel: '#007aff', selIn: '#e5e5ea', sideSel: '#007aff', sideSelFg: '#ffffff', unread: '#000000', pill: '#eeeeef', radius: '10px', mradius: '0px', font: MAC, fontList: MAC, fontMsg: MAC, size: '16px' }),
  mob('ios-mork', 'iOS Mail mörk', 'ios', true, { bg: '#000000', side: '#1c1c1e', title: '#000000', tb: '#121212', list: '#000000', card: '#000000', read: '#000000', hdr: '#000000', fg: '#ffffff', muted: '#8d8d93', border: '#38383a', accent: '#0a84ff', accentFg: '#ffffff', sel: '#0a84ff', selIn: '#2c2c2e', sideSel: '#0a84ff', sideSelFg: '#ffffff', unread: '#ffffff', pill: '#1c1c1e', input: '#1c1c1e', menu: '#1c1c1e', btn: '#1c1c1e', radius: '10px', mradius: '0px', font: MAC, fontList: MAC, fontMsg: MAC, size: '16px' }),
  mob('oled-svart', 'OLED Svart', 'oneui', true, { bg: '#000000', side: '#000000', title: '#000000', tb: '#000000', list: '#0b0b0b', card: '#0b0b0b', read: '#000000', hdr: '#000000', fg: '#eaeaea', muted: '#8c8c8c', border: '#1c1c1c', accent: '#00e5ff', accentFg: '#001014', sel: '#003a42', selIn: '#111', sideSel: '#062a30', sideSelFg: '#bff8ff', unread: '#ffffff', fab: '#00e5ff', fabFg: '#001014', pill: '#141414', input: '#141414', menu: '#141414', btn: '#141414', star: '#00e5ff', radius: '16px', mradius: '24px', size: '15px' }),
  mob('glas-aurora', 'Glas Aurora', 'glass', false, { bg: 'linear-gradient(165deg,#6a5cff 0%,#22c1c3 55%,#a8f0c6 100%)', side: 'rgba(255,255,255,0.86)', title: 'transparent', tb: 'rgba(255,255,255,0.4)', list: 'rgba(255,255,255,0.80)', card: 'rgba(255,255,255,0.80)', read: '#ffffff', hdr: '#ffffff', fg: '#151a2d', muted: '#56607a', border: 'rgba(21,26,45,0.10)', accent: '#5b4bff', sel: '#5b4bff', selIn: 'rgba(91,75,255,0.14)', sideSel: 'rgba(91,75,255,0.16)', sideSelFg: '#20146b', pill: 'rgba(255,255,255,0.7)', fab: '#ffffff', fabFg: '#5b4bff', radius: '16px', mradius: '28px', size: '15px' }),
  mob('glas-natt', 'Glas Natt', 'glass', true, { bg: 'linear-gradient(165deg,#0f0c29 0%,#302b63 55%,#24243e 100%)', side: 'rgba(20,18,40,0.92)', title: 'transparent', tb: 'rgba(0,0,0,0.25)', list: 'rgba(255,255,255,0.08)', card: 'rgba(255,255,255,0.08)', read: '#15132a', hdr: '#15132a', fg: '#f1efff', muted: '#a9a4d6', border: 'rgba(255,255,255,0.10)', accent: '#a78bfa', accentFg: '#1b1240', sel: '#5b45c9', selIn: 'rgba(167,139,250,0.18)', sideSel: 'rgba(167,139,250,0.22)', sideSelFg: '#fff', unread: '#ffffff', pill: 'rgba(255,255,255,0.12)', input: '#1f1b3d', menu: '#1f1b3d', btn: '#26224a', fab: '#a78bfa', fabFg: '#1b1240', radius: '16px', mradius: '28px', size: '15px' }),
  mob('pastell', 'Pastell', 'oneui', false, { bg: '#fdf1e6', side: '#fff7ef', title: '#fdf1e6', tb: '#fdf1e6', list: '#ffffff', card: '#ffffff', read: '#fffdfb', hdr: '#fffdfb', fg: '#3a2a22', muted: '#9a8578', border: '#f1e1d4', accent: '#ff7a59', accentFg: '#ffffff', sel: '#ff7a59', selIn: '#ffe7dc', sideSel: '#ffe1d3', sideSelFg: '#5a2412', unread: '#2a1a12', pill: '#f6e5d8', fab: '#ff7a59', fabFg: '#ffffff', star: '#ff7a59', radius: '18px', mradius: '28px', size: '15px' }),
];
THEMES.unshift(...MOBILE_THEMES);

// ---------------- Toppmoderna och neon ----------------
const F = (n, fb = 'system-ui, sans-serif') => `"${n}", ${fb}`;
const tm = (group, id, name, mobile, dark, font, v, extra = {}) => {
  const b = dark ? BASE_DARK : BASE_LIGHT;
  const fg = v.fg || b.fg;
  const list = v.list || v.card || b.list;
  return { id, name, group, chrome: 'modern', layout: 'three', listStyle: 'cards', toolbar: 'icons', dark, mobile, ...extra,
    vars: { ...b, listFg: fg, readFg: fg, sideFg: fg, tbFg: fg, btnFg: fg, inputFg: fg, menuFg: fg, titleFg: fg,
      side: v.bg, title: v.bg, tb: v.bg, list, listAlt: list, card: list, read: list, hdr: list, selIn: dark ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)',
      sideSel: `color-mix(in srgb, ${v.accent} 18%, transparent)`, sideSelFg: fg, sel: v.accent, colhead: v.bg, radius: '12px', mradius: '28px', size: '14px',
      font, fontList: font, fontMsg: v.fontMsg || font, unread: fg, fab: v.accent, fabFg: v.accentFg || '#fff', pill: dark ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)',
      input: dark ? 'rgba(255,255,255,.06)' : '#ffffff', btn: dark ? 'rgba(255,255,255,.06)' : '#ffffff', btnBorder: dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.12)',
      menu: dark ? '#1c1c22' : '#ffffff', border: dark ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.08)', muted: dark ? '#9aa0ad' : '#6b7280', ...v } };
};
const TM = 'Toppmoderna', NE = 'Neon';
export const MODERN_THEMES = [
  tm(TM, 'aurora', 'Aurora', 'oneui', false, F('Inter'), { bg: '#f3f5fb', card: '#ffffff', fg: '#151826', accent: '#6d5dfc', link: '#5b4bff', star: '#f5a524' }),
  tm(TM, 'frost', 'Frost', 'glass', false, F('Manrope'), { bg: 'linear-gradient(160deg,#dff3ff 0%,#eef1ff 50%,#f6e9ff 100%)', side: 'rgba(255,255,255,.7)', title: 'transparent', tb: 'rgba(255,255,255,.5)', card: 'rgba(255,255,255,.78)', list: 'rgba(255,255,255,.78)', read: '#ffffff', hdr: '#ffffff', fg: '#13202e', accent: '#0ea5e9', colhead: 'transparent' }),
  tm(TM, 'sand-salvia', 'Sand & salvia', 'oneui', false, F('Figtree'), { bg: '#f1ece2', card: '#fbf9f4', fg: '#2d2a25', accent: '#5f7d63', star: '#c98b2e', fontMsg: F('Source Serif 4', 'Georgia, serif') }),
  tm(TM, 'espresso', 'Espresso', 'oneui', true, F('DM Sans'), { bg: '#17120f', card: '#221a16', fg: '#efe5dc', accent: '#d4a373', accentFg: '#1b120c', star: '#e9c46a' }),
  tm(TM, 'skiffer', 'Skiffer', 'oneui', true, F('Inter'), { bg: '#14171b', card: '#1c2026', fg: '#e8ecf1', accent: '#7dd3fc', accentFg: '#062130' }),
  tm(TM, 'champagne', 'Champagne', 'oneui', false, F('Manrope'), { bg: '#f6f0e6', card: '#fffdf8', fg: '#2f2a22', accent: '#b08d57', fontMsg: F('Lora', 'Georgia, serif') }),
  tm(TM, 'midnattsbla', 'Midnattsblå', 'oneui', true, F('Plus Jakarta Sans'), { bg: '#0a1020', card: '#111a2e', fg: '#e5ecff', accent: '#60a5fa', accentFg: '#071226' }),
  tm(TM, 'linne', 'Linne', 'material', false, F('Figtree'), { bg: '#f5f3ee', card: '#ffffff', list: '#f5f3ee', fg: '#22252b', accent: '#3d5a80', fontMsg: F('Source Serif 4', 'Georgia, serif') }),
  tm(TM, 'persika', 'Persika', 'oneui', false, F('Nunito'), { bg: '#fff1ea', card: '#ffffff', fg: '#3a2620', accent: '#f0805e' }),
  tm(TM, 'kobolt', 'Kobolt', 'material', false, F('Sora'), { bg: '#f1f4ff', card: '#ffffff', list: '#f1f4ff', fg: '#0f1530', accent: '#2346ff', pill: '#e3e8ff', fab: '#d9e0ff', fabFg: '#0c1a8a' }),
  tm(TM, 'rose', 'Rosé', 'oneui', false, F('Outfit'), { bg: '#fbeff1', card: '#ffffff', fg: '#35202a', accent: '#d0577b' }),
  tm(TM, 'skogsdimma', 'Skog i dimma', 'oneui', true, F('Manrope'), { bg: '#101613', card: '#17201b', fg: '#e3efe8', accent: '#7fd1a8', accentFg: '#0b1f15' }),
  tm(TM, 'vinterljus', 'Vinterljus', 'ios', false, F('Lexend'), { bg: '#f7f9fc', card: '#ffffff', list: '#ffffff', fg: '#111827', accent: '#4f46e5' }),
  tm(TM, 'grafit-pro', 'Grafit Pro', 'oneui', true, F('Space Grotesk'), { bg: '#0e0e10', card: '#17171a', fg: '#f2f2f2', accent: '#f2f2f2', accentFg: '#0e0e10', star: '#f5d061' }),
  tm(TM, 'lattlast', 'Extra lättläst', 'oneui', false, F('Atkinson Hyperlegible'), { bg: '#f2f4f7', card: '#ffffff', fg: '#0b0f17', accent: '#0b5cd5', size: '16px', muted: '#4b5563' }),
  tm(TM, 'havsglas', 'Havsglas', 'glass', true, F('Outfit'), { bg: 'linear-gradient(165deg,#0f2027 0%,#203a43 50%,#2c5364 100%)', side: 'rgba(10,25,32,.92)', title: 'transparent', tb: 'rgba(0,0,0,.2)', card: 'rgba(255,255,255,.07)', list: 'rgba(255,255,255,.07)', read: '#11242c', hdr: '#11242c', fg: '#e6f4f8', accent: '#5eead4', accentFg: '#042f2a' }),
  // Neon – mörka grunder med lysande accenter
  tm(NE, 'neon-cyber', 'Neon Cyberpunk', 'oneui', true, F('Space Grotesk'), { bg: '#09090f', card: '#12121b', fg: '#f1eefe', accent: '#ff2bd6', link: '#00f0ff', star: '#00f0ff', border: 'rgba(255,43,214,.16)' }, { neon: true }),
  tm(NE, 'neon-synthwave', 'Neon Synthwave', 'glass', true, F('Outfit'), { bg: 'linear-gradient(180deg,#160829 0%,#2b0f45 55%,#4a1557 100%)', side: 'rgba(22,8,41,.94)', title: 'transparent', tb: 'rgba(0,0,0,.22)', card: 'rgba(255,255,255,.06)', list: 'rgba(255,255,255,.06)', read: '#1b0b30', hdr: '#1b0b30', fg: '#fbe9ff', accent: '#ff7edb', link: '#36f9f6', star: '#fede5d', border: 'rgba(255,126,219,.18)' }, { neon: true }),
  tm(NE, 'neon-tokyo', 'Neon Tokyo', 'oneui', true, F('Plus Jakarta Sans'), { bg: '#0c0a1c', card: '#14112c', fg: '#ece9ff', accent: '#7c5cff', link: '#00e0ff', star: '#00e0ff', border: 'rgba(124,92,255,.2)' }, { neon: true }),
  tm(NE, 'neon-miami', 'Neon Miami', 'oneui', true, F('Outfit'), { bg: '#0a1316', card: '#0f1f27', fg: '#e8fbff', accent: '#ff6ec7', link: '#3ef0d0', star: '#3ef0d0', border: 'rgba(62,240,208,.16)' }, { neon: true }),
  tm(NE, 'neon-lime', 'Neon Lime', 'oneui', true, F('Sora'), { bg: '#0b0e09', card: '#131a0f', fg: '#efffe0', accent: '#b6ff3b', accentFg: '#0b0e09', star: '#b6ff3b', border: 'rgba(182,255,59,.15)' }, { neon: true }),
  tm(NE, 'neon-is', 'Neon Is', 'oneui', true, F('Manrope'), { bg: '#061117', card: '#0b1c23', fg: '#e3fbff', accent: '#3ef3ff', accentFg: '#00161a', star: '#3ef3ff', border: 'rgba(62,243,255,.15)' }, { neon: true }),
  tm(NE, 'neon-koral', 'Neon Koral', 'oneui', true, F('DM Sans'), { bg: '#130c0f', card: '#1d1418', fg: '#ffeef0', accent: '#ff6b6b', link: '#ffd166', star: '#ffd166', border: 'rgba(255,107,107,.16)' }, { neon: true }),
  tm(NE, 'neon-ultraviolett', 'Neon Ultraviolett', 'oneui', true, F('Space Grotesk'), { bg: '#0c0517', card: '#170c28', fg: '#f3e8ff', accent: '#b14bff', link: '#ff4bd8', star: '#ff4bd8', border: 'rgba(177,75,255,.2)' }, { neon: true }),
  tm(NE, 'neon-solnedgang', 'Neon Solnedgång', 'glass', true, F('Outfit'), { bg: 'linear-gradient(165deg,#2a0845 0%,#6441a5 60%,#ff8a5b 140%)', side: 'rgba(30,8,50,.94)', title: 'transparent', tb: 'rgba(0,0,0,.2)', card: 'rgba(255,255,255,.07)', list: 'rgba(255,255,255,.07)', read: '#2a0d45', hdr: '#2a0d45', fg: '#fff1e8', accent: '#ffb347', accentFg: '#2a0845', star: '#ffb347' }, { neon: true }),
  tm(NE, 'neon-ljus', 'Neon Ljus', 'oneui', false, F('Space Grotesk'), { bg: '#f5f4ff', card: '#ffffff', fg: '#14112a', accent: '#e11fbf', link: '#0098b8', star: '#e11fbf', border: 'rgba(225,31,191,.14)' }, { neon: true }),
];
THEMES.unshift(...MODERN_THEMES);

export const THEME_GROUPS = ['Toppmoderna', 'Neon', 'Mobil', 'Noixerus', 'Apple Mail', 'Outlook', 'Hotmail', 'Eudora', 'Pegasus Mail', 'Thunderbird', 'Claws Mail', 'Klassiker', 'Moderna'];
// 500 extra teman (väder, OS, Amiga, Mario, Zelda m.fl.), se themes-500.js
THEMES.push(...THEMES_500);
THEME_GROUPS.push(...THEME_GROUPS_500);

export function themeById(id) { return THEMES.find((t) => t.id === id) || THEMES[0]; }

const VAR_NAMES = {
  bg: '--bg', fg: '--fg', muted: '--muted', border: '--border', accent: '--accent', accentFg: '--accent-fg',
  side: '--side', sideFg: '--side-fg', sideSel: '--side-sel', sideSelFg: '--side-sel-fg',
  list: '--list', listAlt: '--list-alt', listFg: '--list-fg', sel: '--sel', selFg: '--sel-fg', selIn: '--sel-in', hover: '--hover',
  read: '--read', readFg: '--read-fg', hdr: '--hdr', tb: '--tb', tbFg: '--tb-fg', title: '--title', titleFg: '--title-fg', titleIn: '--title-in',
  btn: '--btn', btnFg: '--btn-fg', btnBorder: '--btn-border', input: '--input', inputFg: '--input-fg', colhead: '--colhead', colheadFg: '--colhead-fg',
  unread: '--unread', flag: '--flag', link: '--link', radius: '--radius', face: '--face', hi: '--hi', lo: '--lo', dk: '--dk',
  ic1: '--ic1', ic2: '--ic2', star: '--star', menu: '--menu', menuFg: '--menu-fg',
  pill: '--pill', fab: '--fab', fabFg: '--fab-fg', card: '--card', mradius: '--mradius',
  font: '--font', fontList: '--font-list', fontMsg: '--font-msg', size: '--size',
};

export function themeCss(theme) {
  const v = { ...BASE_LIGHT, ...theme.vars };
  if (!theme.vars.listFg) v.listFg = v.fg;
  if (!theme.vars.readFg) v.readFg = v.listFg || v.fg;
  if (!theme.vars.sideFg) v.sideFg = v.fg;
  if (!theme.vars.tbFg) v.tbFg = v.fg;
  if (!theme.vars.btnFg) v.btnFg = v.fg;
  if (!theme.vars.inputFg) v.inputFg = v.fg;
  if (!theme.vars.menuFg) v.menuFg = v.fg;
  if (!theme.vars.colheadFg) v.colheadFg = v.muted;
  if (!theme.vars.hdr) v.hdr = v.read;
  if (!v.fab) v.fab = v.accent;
  if (!v.fabFg) v.fabFg = v.accentFg;
  if (!v.card) v.card = v.list;
  return Object.entries(VAR_NAMES).map(([k, n]) => `${n}:${v[k]};`).join('');
}
