const ICON_PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  'plus-square': '<rect x="3" y="3" width="18" height="18"/><path d="M12 8v8M8 12h8"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3.3 8.2L12 13l8.7-4.8M12 13v9"/>',
  wallet: '<rect x="2" y="6" width="20" height="13"/><path d="M2 10h20M16 14h2"/>',
  cpu: '<rect x="6" y="6" width="12" height="12"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  'shield-check': '<path d="M12 2l8 4v6c0 5-3.4 8.7-8 10-4.6-1.3-8-5-8-10V6l8-4z"/><path d="M9 12l2 2 4-4"/>',
  'check-circle': '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
  'x-circle': '<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lock: '<rect x="4" y="11" width="16" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="4" y="11" width="16" height="10"/><path d="M8 11V7a4 4 0 0 1 7.6-1.6"/>',
  key: '<circle cx="7.5" cy="14.5" r="4.5"/><path d="M11 11l9-9M17 5l3 3M15 7l2 2"/>',
  file: '<path d="M6 2h8l5 5v15H6V2z"/><path d="M14 2v5h5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  copy: '<rect x="9" y="9" width="11" height="11"/><path d="M5 15H4V4h11v1"/>',
  external: '<path d="M14 4h6v6M10 14L20 4M20 14v6H4V4h6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M10 21h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1-2 3.4-.2-.1a1.6 1.6 0 0 0-2 .6l-.1.2h-4l-.1-.2a1.6 1.6 0 0 0-2-.6l-.2.1-2-3.4.1-.1a1.6 1.6 0 0 0 .3-1.8v-.3a1.6 1.6 0 0 0-1.5-1.1H4v-4h.2a1.6 1.6 0 0 0 1.5-1.1v-.3a1.6 1.6 0 0 0-.3-1.8l-.1-.1 2-3.4.2.1a1.6 1.6 0 0 0 2-.6L9.6 3h4l.1.2a1.6 1.6 0 0 0 2 .6l.2-.1 2 3.4-.1.1a1.6 1.6 0 0 0-.3 1.8v.3a1.6 1.6 0 0 0 1.5 1.1h.2v4h-.2a1.6 1.6 0 0 0-1.5 1.1v.3z"/>',
  book: '<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4V4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6V4z"/>',
  'chevron-right': '<path d="M9 6l6 6-6 6"/>',
  'arrow-up-right': '<path d="M7 17L17 7M9 7h8v8"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<polygon points="6,4 20,12 6,20"/>',
  refresh: '<path d="M21 4v6h-6M3 20v-6h6M20 10a8 8 0 0 0-14-4M4 14a8 8 0 0 0 14 4"/>',
  filter: '<polygon points="3,4 21,4 14,13 14,20 10,18 10,13"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
};

export function icon(name, size = 16, className = '') {
  const paths = ICON_PATHS[name] || ICON_PATHS.box;
  const span = document.createElement('span');
  span.className = className ? `app-icon ${className}` : 'app-icon';
  span.setAttribute('aria-hidden', 'true');
  span.style.display = 'inline-flex';
  span.style.flex = 'none';
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter">${paths}</svg>`;
  return span;
}
