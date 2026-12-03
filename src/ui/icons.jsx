// Ikoner (24×24). Linjeikoner i moderna teman, färgfyllda (--ic1/--ic2) i klassiska teman.
const F1 = { fill: 'var(--ic1)' };
const F2 = { fill: 'var(--ic2)' };

const P = {
  inbox: <><path {...F1} d="M3 13l2.5-8h13L21 13v6H3z" /><path d="M3 13l2.5-8h13L21 13M3 13v6h18v-6M3 13h5l1.5 2.5h5L16 13h5" /></>,
  send: <><path {...F1} d="M3 11l18-8-6 18-3-8z" /><path d="M3 11l18-8-6 18-3-8-9-2zM12 13l9-10" /></>,
  sent: <><path {...F2} d="M3 6h18v12H3z" /><path d="M3 6h18v12H3zM3 6l9 7 9-7" /><path d="M14 16h6m-2-2 2 2-2 2" /></>,
  drafts: <><path {...F2} d="M5 3h10l4 4v14H5z" /><path d="M5 3h10l4 4v14H5zM15 3v4h4M8 12h8M8 16h5" /></>,
  trash: <><path {...F1} d="M6 7h12l-1 14H7z" /><path d="M4 7h16M10 3h4l1 4H9zM6 7l1 14h10l1-14M10 11v6M14 11v6" /></>,
  junk: <><path {...F1} d="M12 3l9 16H3z" /><path d="M12 3l9 16H3zM12 9v5M12 16.5v.5" /></>,
  archive: <><path {...F1} d="M4 9h16v11H4z" /><path d="M3 4h18v5H3zM4 9v11h16V9M10 13h4" /></>,
  folder: <><path {...F1} d="M3 6h6l2 2h10v11H3z" /><path d="M3 6h6l2 2h10v11H3z" /></>,
  folderOpen: <><path {...F1} d="M3 19l3-9h16l-3 9z" /><path d="M3 19V6h6l2 2h7v2M3 19l3-9h16l-3 9z" /></>,
  all: <><path {...F2} d="M4 4h16v16H4z" /><path d="M4 4h16v16H4zM8 9h8M8 13h8M8 17h5" /></>,
  star: <><path {...F1} d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z" /><path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z" /></>,
  starFill: <path fill="currentColor" d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z" />,
  flag: <><path {...F1} d="M5 4h11l-2 4 2 4H5z" /><path d="M5 21V4h11l-2 4 2 4H5" /></>,
  flagFill: <path fill="currentColor" stroke="currentColor" d="M5 21V4h11l-2 4 2 4H5" />,
  reply: <path d="M10 8L4 13l6 5v-3.5c5 0 8 1 10 4-0.5-5-3.5-9-10-9.5z" {...F1} />,
  replyAll: <><path d="M12 8l-6 5 6 5v-3.5c4.5 0 7 1 9 4-0.5-5-3-9-9-9.5z" {...F1} /><path d="M7 8l-5 5 5 5" /></>,
  forward: <path d="M14 8l6 5-6 5v-3.5c-5 0-8 1-10 4 .5-5 3.5-9 10-9.5z" {...F1} />,
  compose: <><path {...F2} d="M4 20l1-5L16 4l4 4L9 19z" /><path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4" /></>,
  newMail: <><path {...F2} d="M3 6h18v12H3z" /><path d="M3 6h18v12H3zM3 6l9 7 9-7" /><path d="M19 1v6M16 4h6" /></>,
  refresh: <><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" /></>,
  getMail: <><path {...F1} d="M3 10h18v10H3z" /><path d="M3 10h18v10H3zM3 10l9 6 9-6M12 2v6M9 5l3 3 3-3" /></>,
  search: <><circle {...F2} cx="10.5" cy="10.5" r="6.5" /><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></>,
  settings: <><path {...F2} d="M10.3 2.6h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9-2.6-.5v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8z" /><path d="M10.3 2.6h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9-2.6-.5v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8z" /><circle cx="12" cy="12" r="3.2" /></>,
  attach: <path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.7 17.2a1.7 1.7 0 0 1-2.4-2.4l7.6-7.6" />,
  print: <><path {...F2} d="M6 3h12v6H6z" /><path {...F1} d="M3 9h18v8H3z" /><path d="M6 3h12v6M3 9h18v8h-3M6 17H3M6 14h12v7H6z" /></>,
  read: <><path {...F2} d="M3 10l9-6 9 6v10H3z" /><path d="M3 10l9-6 9 6v10H3zM3 10l9 6 9-6" /></>,
  unreadIc: <><path {...F1} d="M3 6h18v12H3z" /><path d="M3 6h18v12H3zM3 6l9 7 9-7" /></>,
  move: <><path {...F1} d="M3 6h6l2 2h10v11H3z" /><path d="M3 6h6l2 2h10v11H3zM10 13h6m-2-2 2 2-2 2" /></>,
  tag: <><path {...F1} d="M3 3h8l10 10-8 8L3 11z" /><path d="M3 3h8l10 10-8 8L3 11zM7.5 7.5h.01" /></>,
  user: <><circle cx="12" cy="8" r="4" {...F2} /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></>,
  sync: <><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" /></>,
  qr: <><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3M14 20h2M20 14h1" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  min: <path d="M5 18h14" />,
  max: <path d="M5 5h14v14H5z" />,
  restore: <path d="M8 4h12v12M4 8h12v12H4z" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  back: <path d="M15 5l-7 7 7 7" />,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  chevronRight: <path d="M9 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  sparkle: <><path {...F1} d="M12 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" /><path d="M12 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
  palette: <><path {...F2} d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.5-4-8-9-8z" /><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.5-4-8-9-8z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7" r="1" /><circle cx="15" cy="7.5" r="1" /></>,
  image: <><path {...F2} d="M3 5h18v14H3z" /><path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6" /><circle cx="15.5" cy="9" r="1.5" /></>,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  bold: <path d="M7 4h6a4 4 0 0 1 0 8H7zM7 12h7a4 4 0 0 1 0 8H7z" />,
  italic: <path d="M10 4h8M6 20h8M14 4l-4 16" />,
  underline: <path d="M7 4v7a5 5 0 0 0 10 0V4M5 21h14" />,
  strike: <path d="M5 12h14M16 7c-1-1.5-2.5-2-4-2-2.5 0-4 1.3-4 3M8 17c1 1.5 2.5 2 4 2 2.5 0 4-1.3 4-3" />,
  listUl: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  listOl: <path d="M10 6h10M10 12h10M10 18h10M4 5l1-1v4M3.5 14.5c0-1 2.5-1 2.5 0S3.5 16 3.5 17H6" />,
  quote: <path d="M7 7H4v5h3v3l-2 2M17 7h-3v5h3v3l-2 2" />,
  textColor: <><path d="M6 17L12 4l6 13M8.5 12h7" /><path stroke="var(--accent)" stroke-width="3" d="M4 21h16" /></>,
  font: <path d="M4 20l5-15h2l5 15M6 14h8M17 20v-7M14 16h6" />,
  clear: <path d="M5 5l14 14M9 4h10M13 4l-4 16M5 20h7" />,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  code: <path d="M8 6l-6 6 6 6M16 6l6 6-6 6" />,
  save: <><path {...F2} d="M4 4h13l3 3v13H4z" /><path d="M4 4h13l3 3v13H4zM8 4v5h8V4M7 20v-7h10v7" /></>,
  download: <path d="M12 4v11M7 10l5 5 5-5M4 20h16" />,
  open: <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3" />,
  filter: <path d="M3 5h18l-7 8v6l-4 2v-8z" />,
  check: <path d="M4 12l5 5L20 6" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
  thread: <path d="M4 5h16v10H9l-5 4zM8 9h8M8 12h5" />,
  window: <path d="M3 5h18v14H3zM3 9h18" />,
  addressBook: <><path {...F2} d="M5 3h14v18H5z" /><path d="M5 3h14v18H5zM3 7h4M3 12h4M3 17h4" /><circle cx="12" cy="10" r="2.5" /><path d="M8.5 16c.5-2 2-3 3.5-3s3 1 3.5 3" /></>,
  bell: <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" />,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3M15 8l2 2" /></>,
  layout: <path d="M3 4h18v16H3zM9 4v16M9 11h12" />,
  columns: <path d="M3 4h18v16H3zM9 4v16M15 4v16" />,
  type: <path d="M4 7V4h16v3M9 20h6M12 4v16" />,
  mail: <><path {...F1} d="M3 6h18v12H3z" /><path d="M3 6h18v12H3zM3 6l9 7 9-7" /></>,
  important: <><path {...F1} d="M4 5h12l4 7-4 7H4l4-7z" /><path d="M4 5h12l4 7-4 7H4l4-7z" /></>,
};

export function Icon({ name, size = 18, className = '', style, title }) {
  const p = P[name] || P.mail;
  return (
    <svg class={'ic ' + className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style={style} aria-hidden={title ? undefined : 'true'}>
      {title ? <title>{title}</title> : null}
      {p}
    </svg>
  );
}

export const ROLE_ICON = { inbox: 'inbox', sent: 'sent', drafts: 'drafts', trash: 'trash', junk: 'junk', archive: 'archive', all: 'all', flagged: 'star', important: 'important' };
