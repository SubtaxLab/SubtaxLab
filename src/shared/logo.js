/**
 * Returns an inline SVG recreation of the SubtexLab geometric Z/S mark.
 * Each copy receives a unique gradient id suffix to avoid SVG id collisions.
 *
 * @param {string} idSuffix
 * @param {'brand' | 'monolith' | 'outline' | 'preloader'} [variant='brand']
 * @param {string} [extraClass='']
 */
export function logoSVG(idSuffix, variant = 'brand', extraClass = '') {
  const cls = extraClass ? `logo-mark ${extraClass}` : 'logo-mark';

  if (variant === 'outline') {
    return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <polyline points="58,10 12,12 12,52 88,46 88,88 42,90"
                fill="none" stroke="currentColor" stroke-width="2.5"
                stroke-linejoin="miter" stroke-linecap="square"/>
      <polygon points="44,10 93,7 30,83 58,81 54,91 8,93 71,18 40,19"
               fill="none" stroke="currentColor" stroke-width="2"/>
      <polygon points="12,52 26,22 35,26" fill="none" stroke="currentColor" stroke-width="1.5"/>
      <polygon points="88,46 74,75 65,72" fill="none" stroke="currentColor" stroke-width="1.5"/>
    </svg>`;
  }

  const silverId = `sx-silver-${idSuffix}`;
  const zId = `sx-z-${idSuffix}`;
  const facetId = `sx-facet-${idSuffix}`;

  const zFill = variant === 'monolith' ? '#07080C' : `url(#${zId})`;
  const spikeFill = variant === 'monolith' ? '#0E1118' : `url(#${facetId})`;
  const preBracketClass = variant === 'preloader' ? ' class="pre-bracket"' : '';
  const preZClass = variant === 'preloader' ? ' class="pre-z"' : '';
  const preSpikeClass = variant === 'preloader' ? ' class="pre-spike"' : '';

  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${silverId}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#EEF0F3"/>
        <stop offset="1" stop-color="#9AA1AC"/>
      </linearGradient>
      <linearGradient id="${zId}" x1="1" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#17C3A2"/>
        <stop offset="1" stop-color="#2F3FA8"/>
      </linearGradient>
      <linearGradient id="${facetId}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#6FE3CC"/>
        <stop offset="1" stop-color="#3A56C4"/>
      </linearGradient>
    </defs>
    <polyline${preBracketClass} points="58,10 12,12 12,52 88,46 88,88 42,90"
              fill="none" stroke="url(#${silverId})" stroke-width="7"
              stroke-linejoin="miter" stroke-linecap="square"/>
    <polygon${preZClass} points="44,10 93,7 30,83 58,81 54,91 8,93 71,18 40,19" fill="${zFill}"/>
    <polygon${preSpikeClass} points="12,52 26,22 35,26" fill="${spikeFill}" opacity=".9"/>
    <polygon${preSpikeClass} points="88,46 74,75 65,72" fill="${spikeFill}" opacity=".9"/>
  </svg>`;
}
