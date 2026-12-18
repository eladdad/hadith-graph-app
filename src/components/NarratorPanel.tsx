import { Fragment, useMemo, useState } from 'react';
import { getNarratorFocus, type FocusNeighbor } from '../narratorFocus';
import type { HadithReport } from '../types';
import './NarratorPanel.css';

interface NarratorPanelProps {
  name: string;
  locations?: string[];
  reports: HadithReport[];
  reportNumbers: ReadonlyMap<string, number>;
  isCollector: boolean;
  disabled: boolean;
  onCollectorChange: (isCollector: boolean) => void;
  onSelectReport: (id: string) => void;
  onClose: () => void;
  message?: string;
}

function Neighbors({ title, people }: { title: string; people: FocusNeighbor[] }) {
  if (!people.length) return null;
  return (
    <div>
      <h3>{title} <span>{people.length}</span></h3>
      <p className="narrator-names">
        {people.map(({ name }, index) => (
          <Fragment key={name}>{index > 0 && ', '}<bdi>{name}</bdi></Fragment>
        ))}
      </p>
    </div>
  );
}

const REPORT_LIMIT = 12;

export function NarratorPanel({
  name, locations, reports, reportNumbers, isCollector, disabled, onCollectorChange, onSelectReport, onClose, message,
}: NarratorPanelProps) {
  const { reportReferences, sources, students } = useMemo(
    () => getNarratorFocus(reports, name, reportNumbers),
    [reports, name, reportNumbers],
  );
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? reportReferences : reportReferences.slice(0, REPORT_LIMIT);

  return (
    <section className="panel editor-panel narrator-panel" aria-label="Narrator details">
      <div className="editor-header">
        <div>
          <p className="eyebrow">Narrator</p>
          <h2><bdi>{name}</bdi></h2>
          {locations?.length ? (
            <p className="narrator-locations">
              <svg role="img" aria-label="Locations" viewBox="0 0 20 20" fill="none">
                <path d="M10 18s6-6.3 6-10a6 6 0 1 0-12 0c0 3.7 6 10 6 10Z" />
                <circle cx="10" cy="8" r="2" />
              </svg>
              {locations.map((place, index) => (
                <Fragment key={place}>{index > 0 && ', '}<bdi>{place}</bdi></Fragment>
              ))}
            </p>
          ) : null}
        </div>
        <button type="button" aria-label="Close narrator details" onClick={onClose}>Close</button>
      </div>

      <div className="narrator-setting">
        <label className="narrator-collector-setting">
          <input
            type="checkbox"
            checked={isCollector}
            disabled={disabled}
            aria-describedby="collector-description"
            onChange={(event) => onCollectorChange(event.target.checked)}
          />
          Collector
        </label>
        <p id="collector-description" className="subtitle">
          In Merged, give this narrator a separate node for each report in the bundle. Trie stays unchanged.
        </p>
      </div>

      <div>
        <h3>Reports in graph <span>{reportReferences.length}</span></h3>
        <div className="narrator-reports">
          {shown.map((report) => (
            <button type="button" key={report.id} aria-label={`Open report #${report.number}`}
              onClick={() => onSelectReport(report.id)}>#{report.number}</button>
          ))}
          {reportReferences.length > REPORT_LIMIT && (
            <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show fewer' : 'Show all'}
            </button>
          )}
        </div>
      </div>
      <Neighbors title="Sources" people={sources} />
      <Neighbors title="Students" people={students} />
      {message && <div className="status" role="status">{message}</div>}
    </section>
  );
}
