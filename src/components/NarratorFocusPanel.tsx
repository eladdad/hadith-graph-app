import { Fragment, useMemo, useState } from 'react';
import { buildMatnTextSegments, colorWithAlpha } from '../matnHighlights';
import { EMPTY_NARRATOR_FILTER, type NarratorFilter, type NarratorFocusMode, type NarratorOption } from '../narratorFocus';
import type { HadithReport, HighlightLegendItem } from '../types';
import { ReportNoteCard } from './ReportNoteCard';
import '../narratorFocus.css';

interface NarratorFocusControlsProps {
  options: NarratorOption[];
  hasElementFilters: boolean;
  filter: NarratorFilter;
  mode: NarratorFocusMode;
  onFilterChange: (filter: NarratorFilter) => boolean;
  onModeChange: (mode: NarratorFocusMode) => void;
}

function searchableName(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').toLocaleLowerCase();
}

function renderOption({ name, reportCount }: NarratorOption) {
  return <option key={name} value={name}>{name} ({reportCount})</option>;
}

export function NarratorFocusControls({
  options,
  hasElementFilters,
  filter,
  mode,
  onFilterChange,
  onModeChange,
}: NarratorFocusControlsProps) {
  const [query, setQuery] = useState('');
  const { included, excluded } = filter;
  const hasFilters = included.size > 0 || excluded.size > 0;
  const narrator = included.size === 1 ? [...included][0] : null;
  const { focusOptions, availableOptions } = useMemo(() => {
    const search = searchableName(query.trim());
    const matching = options.filter(({ name }) => name === narrator
      || (!excluded.has(name) && (!search || searchableName(name).includes(search))));
    return {
      focusOptions: matching.map(renderOption),
      availableOptions: matching.filter(({ name }) => !included.has(name)).map(renderOption),
    };
  }, [options, narrator, included, excluded, query]);

  function changeFilter(next: NarratorFilter) {
    if (onFilterChange(next)) setQuery('');
  }

  function renderAddPicker(group: keyof NarratorFilter) {
    const label = group === 'included' ? 'Include narrator' : 'Exclude narrator';
    return (
      <select
        aria-label={label}
        value=""
        disabled={availableOptions.length === 0}
        onChange={(event) => changeFilter({ ...filter, [group]: new Set(filter[group]).add(event.target.value) })}
      >
        <option value="" disabled>{label}…</option>
        {availableOptions}
      </select>
    );
  }

  function renderSelectedNames(group: keyof NarratorFilter) {
    if (!filter[group].size) return null;
    return (
      <div className={`narrator-filter-group ${group}`}>
        <span>{group === 'included' ? 'Include all' : 'Exclude any'}</span>
        {[...filter[group]].map((name) => (
          <button
            type="button"
            key={name}
            aria-label={`Remove ${group} narrator ${name}`}
            onClick={() => {
              const next = new Set(filter[group]);
              next.delete(name);
              onFilterChange({ ...filter, [group]: next });
            }}
          >
            <bdi>{name}</bdi><span aria-hidden="true">×</span>
          </button>
        ))}
      </div>
    );
  }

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
        {included.size <= 1 && (
          <select
            aria-label="Focus narrator"
            value={narrator ?? ''}
            onChange={(event) => changeFilter({
              included: new Set(event.target.value ? [event.target.value] : []),
              excluded,
            })}
          >
            <option value="">{narrator ? 'Clear focus' : focusOptions.length ? 'Focus narrator…' : 'No more matches'}</option>
            {focusOptions}
          </select>
        )}
        {included.size > 0 && renderAddPicker('included')}
        {renderAddPicker('excluded')}
      </div>
      {hasFilters && (
        <div className="narrator-focus-actions">
          <div className="narrator-focus-modes" role="group" aria-label="Narrator focus mode">
            <button
              type="button"
              disabled={!narrator}
              title="Focus on one narrator to see their sources and students"
              aria-pressed={mode === 'local'}
              onClick={() => onModeChange('local')}
            >
              Sources &amp; students
            </button>
            <button type="button" aria-pressed={mode === 'reports'} onClick={() => onModeChange('reports')}>
              Complete reports
            </button>
          </div>
          <button type="button" onClick={() => changeFilter(EMPTY_NARRATOR_FILTER)}>
            {hasElementFilters ? 'Clear focus' : 'All reports'}
          </button>
        </div>
      )}
      {hasFilters && (
        <div className="narrator-filter-selections">
          {renderSelectedNames('included')}
          {renderSelectedNames('excluded')}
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
