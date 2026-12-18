import { Fragment, useMemo, useState } from 'react';
import { buildMatnTextSegments, colorWithAlpha } from '../matnHighlights';
import type { NarratorFocusMode, NarratorOption } from '../narratorFocus';
import type { HadithReport, HighlightLegendItem } from '../types';
import { ReportNoteCard } from './ReportNoteCard';
import '../narratorFocus.css';

interface NarratorFocusControlsProps {
  options: NarratorOption[];
  hasElementFilters: boolean;
  narrator: string | null;
  mode: NarratorFocusMode;
  onNarratorChange: (name: string | null) => void;
  onModeChange: (mode: NarratorFocusMode) => void;
  hasSidebarNarrator: boolean;
  isCollector: boolean;
  onCollectorChange: (isCollector: boolean) => void;
  collectorDisabled: boolean;
}

function searchableName(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').toLocaleLowerCase();
}

export function NarratorFocusControls({
  options,
  hasElementFilters,
  narrator,
  mode,
  onNarratorChange,
  onModeChange,
  hasSidebarNarrator,
  isCollector,
  onCollectorChange,
  collectorDisabled,
}: NarratorFocusControlsProps) {
  const [query, setQuery] = useState('');
  const visibleOptions = useMemo(() => {
    const search = searchableName(query.trim());
    return options.filter((option) => option.name === narrator || searchableName(option.name).includes(search))
      .map((option) => (
        <option key={option.name} value={option.name}>
          {option.name} ({option.reportCount})
        </option>
      ));
  }, [options, narrator, query]);

  const collectorHelp = 'In Merged, show this narrator separately for each report. This applies to the whole bundle. Trie is unchanged.';
  return (
    <section className="narrator-focus-controls" aria-label="Narrator focus">
      <div className="narrator-focus-picker">
        <label>
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5.75" /><path d="m13 13 4.5 4.5" />
          </svg>
          <input
            type="search"
            aria-label="Search narrators"
            placeholder="Search narrators…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <select
          aria-label="Focus narrator"
          value={narrator ?? ''}
          onChange={(event) => onNarratorChange(event.target.value || null)}
        >
          <option value="">Focus narrator…</option>
          {visibleOptions}
        </select>
      </div>
      {narrator && (
        <div className="narrator-focus-actions">
          <div className="narrator-focus-modes" role="group" aria-label="Narrator focus mode">
            <button type="button" aria-pressed={mode === 'local'} onClick={() => onModeChange('local')}>
              Sources &amp; students
            </button>
            <button type="button" aria-pressed={mode === 'reports'} onClick={() => onModeChange('reports')}>
              Complete reports
            </button>
          </div>
          <label className="narrator-collector-setting" title={collectorHelp}>
            <input
              type="checkbox"
              aria-label={hasSidebarNarrator ? `Collector for ${narrator}` : undefined}
              checked={isCollector}
              onChange={(event) => onCollectorChange(event.target.checked)}
              disabled={collectorDisabled}
              aria-description={collectorHelp}
            />
            Collector
          </label>
          <button type="button" onClick={() => {
            setQuery('');
            onNarratorChange(null);
          }}>
            {hasElementFilters ? 'Clear focus' : 'All reports'}
          </button>
        </div>
      )}
    </section>
  );
}

interface NarratorFocusReportProps {
  report: HadithReport | null;
  reportNumber: number;
  highlightLegend: HighlightLegendItem[];
  matnFontSize: number;
  onEditNote: () => void;
}

export function NarratorFocusReport({ report, reportNumber, highlightLegend, matnFontSize, onEditNote }: NarratorFocusReportProps) {
  const segments = useMemo(() => report ? buildMatnTextSegments(
    report.matn,
    report.matnHighlights,
    new Map(highlightLegend.map((item) => [item.id, item])),
  ) : [], [report, highlightLegend]);

  if (!report) {
    return <p className="narrator-focus-report-empty">Open a report-count badge, then choose a report number to read its wording and source notes.</p>;
  }

  return (
    <section className="narrator-focus-report" aria-label={`Report #${reportNumber} details`}>
      <div className="narrator-focus-section-heading">
        <h3>Report #{reportNumber} wording</h3>
        <p className="focus-report-chain" dir="ltr">
          {report.isnad.map((name, index) => (
            <Fragment key={`${name}-${index}`}>
              {index > 0 ? ' → ' : null}<bdi>{name}</bdi>
            </Fragment>
          ))}
        </p>
      </div>
      <p className="focus-report-matn" dir="auto" style={{ fontSize: `${matnFontSize}px` }}>
        {segments.map((segment, index) => segment.color ? (
          <mark
            key={segment.highlightId ?? index}
            title={segment.label}
            style={{ backgroundColor: colorWithAlpha(segment.color, 0.24), color: 'inherit' }}
          >
            {segment.text}
          </mark>
        ) : <span key={index}>{segment.text}</span>)}
      </p>
      <ReportNoteCard
        className="report-note-card focus-report-note"
        report={report}
        reportLabel={`Report #${reportNumber}`}
        onEdit={onEditNote}
      />
    </section>
  );
}
