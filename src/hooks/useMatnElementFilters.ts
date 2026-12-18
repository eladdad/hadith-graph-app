import { useCallback, useEffect, useMemo, useState } from 'react';
import type { HadithReport, HighlightLegendItem } from '../types';

type MatchMode = 'all' | 'any';

export function useMatnElementFilters(reports: HadithReport[], legend: HighlightLegendItem[]) {
  const [selected, setSelected] = useState<string[]>([]);
  const [match, setMatch] = useState<MatchMode>('all');

  // Prune deleted labels, but keep unused ones selectable even with zero matches.
  const ids = useMemo(() => {
    const valid = new Set(legend.map((entry) => entry.id));
    const next = selected.filter((id) => valid.has(id));
    return next.length === selected.length ? selected : next;
  }, [legend, selected]);
  useEffect(() => {
    if (ids !== selected) setSelected(ids);
  }, [ids, selected]);

  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const report of reports) {
      const labels = new Set(report.matnHighlights.map((highlight) => highlight.legendId));
      labels.forEach((id) => result.set(id, (result.get(id) ?? 0) + 1));
    }
    return result;
  }, [reports]);

  const visibleReports = useMemo(() => {
    if (ids.length === 0) return reports;
    return reports.filter((report) => {
      const labels = new Set(report.matnHighlights.map((highlight) => highlight.legendId));
      return match === 'all' ? ids.every((id) => labels.has(id)) : ids.some((id) => labels.has(id));
    });
  }, [reports, ids, match]);

  const toggle = (id: string) => setSelected((previous) => previous.includes(id)
    ? previous.filter((value) => value !== id) : [...previous, id]);
  const clear = () => setSelected([]);
  const reset = useCallback(() => {
    setSelected([]);
    setMatch('all');
  }, []);

  return { legend, ids, match, setMatch, counts, toggle, clear, reset, visibleReports };
}

export type MatnFilters = ReturnType<typeof useMatnElementFilters>;
