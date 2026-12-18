import { Fragment, useId, useMemo, useState } from 'react';
import { orderMatnsBySimilarity } from '../matnSimilarity';
import type { HadithReport, HighlightLegendItem } from '../types';
import { useMatnElementFilters } from '../hooks/useMatnElementFilters';
import { MatnElementFilters } from './MatnElementFilters';
import { HighlightedMatn } from './HighlightedMatn';
import './MatnView.css';

interface MatnViewProps {
  reports: HadithReport[];
  legend: HighlightLegendItem[];
  fontSize: number;
  selectedReportId?: string;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  onSelectReport: (reportId: string) => void;
}

export function MatnView({ reports, legend, fontSize, selectedReportId, isSidebarOpen, onToggleSidebar, onSelectReport }: MatnViewProps) {
  const [order, setOrder] = useState('similarity');
  const [isElementsOpen, setIsElementsOpen] = useState(true);
  const elementsPanelId = useId();
  const orderedReports = useMemo(
    () => order === 'similarity' ? orderMatnsBySimilarity(reports, legend) : reports,
    [reports, legend, order],
  );
  const filters = useMatnElementFilters(orderedReports, legend);
  const { visibleReports } = filters;
  const hasFilters = filters.ids.length > 0;
  const reportNumbers = useMemo(() => new Map(reports.map((report, index) => [report.id, index + 1])), [reports]);

  return (
    <section className="graph-card matn-view" aria-label="Matns and highlights">
      <div className="graph-header">
        <div className="graph-toolbar">
          <div className="graph-title-block">
            <h2>Matns &amp; highlights</h2>
            <p aria-live="polite" aria-atomic="true">{hasFilters ? `${visibleReports.length} of ` : ''}{reports.length} report{reports.length === 1 ? '' : 's'}</p>
          </div>
          <div className="graph-toolbar-actions">
            <label className="matn-order-control">
              <span>Order by</span>
              <select value={order} onChange={(event) => setOrder(event.target.value)}>
                <option value="similarity">Similar highlights</option>
                <option value="bundle">Bundle order</option>
              </select>
            </label>
            {legend.length > 0 ? (
              <>
                <button
                  type="button"
                  aria-expanded={isElementsOpen}
                  aria-controls={elementsPanelId}
                  onClick={() => setIsElementsOpen((current) => !current)}
                >{isElementsOpen ? 'Hide elements' : 'Show elements'}</button>
                {!isElementsOpen && hasFilters ? (
                  <button type="button" onClick={filters.clear}>Clear filters</button>
                ) : null}
              </>
            ) : null}
            <button type="button" onClick={onToggleSidebar}>{isSidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}</button>
          </div>
        </div>
        <div className="matn-view-guide">
          <p>{order === 'similarity'
            ? 'Matns with shared highlight labels and similar coverage are placed next to each other. Unhighlighted reports appear last.'
            : 'Reports appear in their original bundle order.'}</p>
          {legend.length > 0 ? (
            <MatnElementFilters filters={filters} id={elementsPanelId} hidden={!isElementsOpen} />
          ) : reports.length > 0 ? <p>Add highlights in the report editor to compare patterns here.</p> : null}
        </div>
      </div>
      <div className="matn-reading-scroll">
        {reports.length === 0 ? (
          <div className="matn-view-empty">
            <p className="eyebrow">Read the wordings together</p>
            <h3>Your matns will appear here</h3>
            <p>Create a report in the sidebar, import a bundle, or load the example from Options.</p>
          </div>
        ) : visibleReports.length === 0 ? (
          <div className="matn-view-empty">
            <h3>No matns match these elements</h3>
            <p>Change the selected elements or clear the filters to see all reports.</p>
            <button type="button" onClick={filters.clear}>Show all reports</button>
          </div>
        ) : (
          <ol className="matn-reading-list" aria-label="Matns">
            {visibleReports.map((report) => {
              const reportNumber = reportNumbers.get(report.id);
              const labelIds = new Set(report.matnHighlights.map((highlight) => highlight.legendId));
              const reportLegend = legend.filter((entry) => labelIds.has(entry.id));
              return (
                <li key={report.id} className={`matn-reading-card${selectedReportId === report.id ? ' selected' : ''}`} data-report-id={report.id}>
                  <div className="matn-reading-reference">
                    <button
                      type="button"
                      aria-label={`Edit report #${reportNumber}`}
                      aria-pressed={selectedReportId === report.id}
                      onClick={() => onSelectReport(report.id)}
                    >Report #{reportNumber}</button>
                    <ul className="matn-reading-labels" aria-label={`Report #${reportNumber} highlight labels`}>
                      {reportLegend.length > 0 ? reportLegend.map((entry) => (
                        <li key={entry.id}><i style={{ backgroundColor: entry.color }} aria-hidden="true" />{entry.label}</li>
                      )) : <li className="matn-reading-unhighlighted">No highlights</li>}
                    </ul>
                  </div>
                  <p className="matn-reading-isnad" dir="ltr" aria-label={`Report #${reportNumber} isnad`}>
                    <span className="matn-reading-isnad-label">Isnād: </span>
                    {report.isnad.map((name, index) => (
                      <Fragment key={`${name}-${index}`}>
                        {index > 0 ? ' → ' : null}<bdi>{name}</bdi>
                      </Fragment>
                    ))}
                  </p>
                  <HighlightedMatn
                    className="matn-reading-text"
                    text={report.matn}
                    highlights={report.matnHighlights}
                    legend={legend}
                    dir="auto"
                    style={{ fontSize: `${fontSize}px` }}
                  />
                </li>
              );
            })}
          </ol>
        )}
      </div>
      <div className="graph-footer"><span>Report numbers follow the bundle. Select a report number to edit its text or highlights.</span></div>
    </section>
  );
}
