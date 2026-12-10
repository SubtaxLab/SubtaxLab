import { STRINGS } from '../content/strings.js';
import { h } from './dom.js';

const STATUS_CLASS = {
  draft: 'badge--muted',
  sealed: 'badge--info',
  matched: 'badge--info',
  running: 'badge--warn',
  witnessing: 'badge--warn',
  passed: 'badge--ok',
  failed: 'badge--bad',
  settled: 'badge--settled',
  refunded: 'badge--muted',
};

export function Badge(status, customLabel = null) {
  const key = String(status || 'draft').toLowerCase();
  const variant = STATUS_CLASS[key] || 'badge--muted';
  const text = customLabel || STRINGS.statuses[key] || key;

  return h(
    'span',
    { className: `badge ${variant}` },
    key === 'running' ? h('span', { className: 'badge__dot', 'aria-hidden': 'true' }) : null,
    text
  );
}
