import { h } from './dom.js';

export function Table({
  columns = [],
  rows = [],
  initialSort = null,
  onRowClick = null,
  empty = null,
}) {
  if (!rows.length && empty) {
    return empty;
  }

  let sortKey = initialSort?.key || null;
  let sortDir = initialSort?.dir || 'asc';

  const wrapper = h('div', { className: 'table-wrap' });

  const render = () => {
    const sorted = [...rows];
    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      sorted.sort((a, b) => {
        const av = col?.sortValue ? col.sortValue(a) : a[sortKey];
        const bv = col?.sortValue ? col.sortValue(b) : b[sortKey];
        if (av === bv) return 0;
        const cmp = av < bv ? -1 : 1;
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }

    const thead = h(
      'thead',
      null,
      h(
        'tr',
        null,
        columns.map((col) => {
          const isSorted = sortKey === col.key;
          const ariaSort = col.sortable
            ? isSorted
              ? sortDir === 'asc'
                ? 'ascending'
                : 'descending'
              : 'none'
            : null;

          return h(
            'th',
            { scope: 'col', 'aria-sort': ariaSort },
            col.sortable
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'data-table__sort-btn',
                    onClick: () => {
                      if (sortKey === col.key) {
                        sortDir = sortDir === 'asc' ? 'desc' : 'asc';
                      } else {
                        sortKey = col.key;
                        sortDir = 'asc';
                      }
                      render();
                    },
                  },
                  col.label,
                  h(
                    'span',
                    { 'aria-hidden': 'true' },
                    isSorted ? (sortDir === 'asc' ? '↑' : '↓') : '↕'
                  )
                )
              : col.label
          );
        })
      )
    );

    const tbody = h(
      'tbody',
      null,
      sorted.map((row) =>
        h(
          'tr',
          {
            className: onRowClick ? 'is-clickable' : null,
            tabIndex: onRowClick ? 0 : null,
            onClick: onRowClick ? () => onRowClick(row) : null,
            onKeyDown: onRowClick
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onRowClick(row);
                  }
                }
              : null,
          },
          columns.map((col) => {
            const val = col.render ? col.render(row) : row[col.key];
            return h('td', { dataset: { label: col.label } }, val);
          })
        )
      )
    );

    wrapper.innerHTML = '';
    wrapper.appendChild(h('table', { className: 'data-table' }, thead, tbody));
  };

  render();
  return wrapper;
}
