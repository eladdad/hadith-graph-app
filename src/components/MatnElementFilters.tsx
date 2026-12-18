import { useEffect, useId, useRef, useState } from 'react';
import type { MatnFilters } from '../hooks/useMatnElementFilters';
import './MatnView.css';

interface MatnElementFiltersProps {
  filters: MatnFilters;
  id: string;
  hidden?: boolean;
  showClear?: boolean;
  disabled?: boolean;
}

export function MatnElementFilters({ filters, id, hidden, disabled, showClear = true }: MatnElementFiltersProps) {
  const { legend, ids, match, setMatch, counts, toggle, clear } = filters;
  return (
    <fieldset id={id} className="matn-element-filters" hidden={hidden} disabled={disabled}>
      <legend>Filter by matn elements</legend>
      <p>{match === 'all'
        ? 'Show reports containing every selected element.'
        : 'Show reports containing at least one selected element.'}</p>
      <div className="matn-filter-actions">
        <label className="matn-order-control">
          <span>Match elements</span>
          <select value={match} onChange={(event) => setMatch(event.target.value === 'any' ? 'any' : 'all')}>
            <option value="all">All selected elements</option>
            <option value="any">Any selected element</option>
          </select>
        </label>
        {showClear && <button type="button" disabled={!ids.length} onClick={clear}>Clear filters</button>}
      </div>
      <ul className="matn-view-legend" aria-label="Matn highlight legend">
        {legend.map((entry, index) => (
          <li key={entry.id}>
            <button
              type="button"
              aria-label={`Filter by ${entry.label}`}
              aria-describedby={`${id}-${index}`}
              aria-pressed={ids.includes(entry.id)}
              onClick={() => toggle(entry.id)}
            >
              <i style={{ backgroundColor: entry.color }} aria-hidden="true" />
              <bdi>{entry.label}</bdi>
              <span id={`${id}-${index}`} className="matn-element-count" title="Reports containing this element">
                <span className="matn-filter-count-description">Reports containing this element: </span>{counts.get(entry.id) ?? 0}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

interface GraphElementFilterProps {
  filters: MatnFilters;
  hasFocus: boolean;
  disabled: boolean;
}

export function GraphElementFilter({ filters, hasFocus, disabled }: GraphElementFilterProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = filters.legend.filter((entry) => filters.ids.includes(entry.id));

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);

  return (
    <div className="graph-element-filter" ref={root} onKeyDown={(event) => {
      if (open && event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button
        type="button"
        className="graph-element-trigger"
        ref={trigger}
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        title={selected.map((entry) => entry.label).join(', ')}
        disabled={disabled}
        onClick={() => setOpen((previous) => !previous)}
      >
        Matn elements
        {selected.length > 0 && <span>{selected.length}</span>}
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>
      {open && (
        <div className="graph-element-panel">
          <MatnElementFilters filters={filters} id={panelId} disabled={disabled} showClear={false} />
        </div>
      )}
      {selected.length > 0 && (
        <button type="button" disabled={disabled} onClick={filters.clear}>
          {hasFocus ? 'Clear elements' : 'Clear filters'}
        </button>
      )}
    </div>
  );
}
