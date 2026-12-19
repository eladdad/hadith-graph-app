import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { bundleToJson, getEdgeIdsForReport, getNodeIdsForReport } from '../src/bundle';
import type { GraphRepresentation } from '../src/types';
import { getGraphNode, importJson, makeBundle, makeReport } from './helpers';

const reports = [
  makeReport('plain', ['Root', 'Shared', 'A'], 'No highlights.'),
  { ...makeReport('mercy', ['Root', 'Shared', 'B'], 'Mercy and mercy.'),
    matnHighlights: [
      { id: 'm1', legendId: 'mercy', start: 0, end: 5 },
      { id: 'm2', legendId: 'mercy', start: 10, end: 15 },
    ] },
  { ...makeReport('justice', ['Other', 'C'], 'Justice.'),
    matnHighlights: [{ id: 'j1', legendId: 'justice', start: 0, end: 7 }] },
  { ...makeReport('both', ['Root', 'Shared', 'D'], 'Mercy and justice.'),
    matnHighlights: [
      { id: 'm3', legendId: 'mercy', start: 0, end: 5 },
      { id: 'j2', legendId: 'justice', start: 10, end: 17 },
    ] },
];
const bundle = makeBundle(reports, {
  highlightLegend: [
    { id: 'mercy', label: 'Mercy', color: '#f59e0b' },
    { id: 'justice', label: 'Justice', color: '#10b981' },
  ],
  nodePositions: { 'n:Root': { x: 1100, y: 140 }, 'm:plain': { x: 500, y: 900 } },
});

afterEach(() => vi.restoreAllMocks());

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const elements = () => button(/^Matn elements/i);

async function setup() {
  const user = userEvent.setup();
  const { container } = render(<App />);
  await importJson(container, bundleToJson(bundle));
  await screen.findByRole('button', { name: 'Show 3 reports: Root attributions' });
  return { user, container };
}

function expectChains(container: HTMLElement, numbers: number[], mode: GraphRepresentation = 'merged') {
  const matching = numbers.map((number) => reports[number - 1]);
  const ids = (selector: string, attribute: string) => new Set(
    Array.from(container.querySelectorAll(selector), (item) => item.getAttribute(attribute)),
  );
  expect(ids('.graph-svg [data-node-id]', 'data-node-id')).toEqual(new Set(matching.flatMap((r) => getNodeIdsForReport(r, mode))));
  expect(ids('path.graph-edge', 'data-edge-id')).toEqual(new Set(matching.flatMap((r) => getEdgeIdsForReport(r, mode))));
}

describe('transmission graph matn element filters', () => {
  it('rebuilds merged and trie chains for all or any elements and clears with the panel closed', async () => {
    const { user, container } = await setup();
    expect(elements()).toHaveAttribute('aria-expanded', 'false');
    await user.click(elements());
    const match = screen.getByRole('combobox', { name: 'Match elements' });
    expect(match).toHaveValue('all');
    expect(within(button('Filter by Mercy')).getByText('2')).toBeInTheDocument();
    await user.click(button('Filter by Mercy'));
    expectChains(container, [2, 4]);
    expect(button('Show 2 reports: Root attributions')).toBeInTheDocument();
    await user.click(button('Filter by Justice'));
    expectChains(container, [4]);
    await user.selectOptions(match, 'any');
    expectChains(container, [2, 3, 4]);
    await user.click(elements());
    await user.click(button('Trie'));
    expectChains(container, [2, 3, 4], 'trie');
    await user.click(button('Clear filters'));
    expectChains(container, [1, 2, 3, 4], 'trie');
  });

  it('intersects narrator focus with elements and retains bundle numbers on source badges', async () => {
    const { user, container } = await setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Focus narrator' }), 'Shared');
    await user.click(elements());
    await user.click(button('Filter by Justice'));
    await user.click(elements());
    expect(container.querySelectorAll('.graph-svg [data-node-id]')).toHaveLength(3);
    await user.click(button('Show 1 report: Root → Shared'));
    await user.click(button('Select report #4'));
    expect(screen.getByRole('region', { name: 'Report #4 details' })).toHaveTextContent('Mercy and justice.');
    await user.click(button('Complete reports'));
    expectChains(container, [4]);
    expect(getGraphNode(container, 'm:both')).toHaveClass('selected');
    expect(button('Clear elements')).toBeEnabled();
    await user.click(button('Clear focus'));
    expectChains(container, [3, 4]);
  });

  it('counts included and excluded narrators while collapsed and keeps matn elements when clearing focus', async () => {
    const { user, container } = await setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Focus narrator' }), 'Shared');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Include narrator' }), 'Other');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Exclude narrator' }), 'D');
    expectChains(container, [1, 2, 3]);
    await user.click(elements());
    await user.click(button('Filter by Justice'));
    await user.click(elements());
    expectChains(container, [3]);

    await user.click(button('Filters'));
    expect(button('Filters (4)')).toHaveAttribute('aria-expanded', 'false');
    expectChains(container, [3]);
    await user.click(button('Filters (4)'));
    await user.click(button('Clear focus'));
    expectChains(container, [3, 4]);
  });

  it('keeps a disjoint focus empty and resets filters on import even when legend IDs are reused', async () => {
    const { user, container } = await setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Focus narrator' }), 'Other');
    await user.click(elements());
    await user.click(button('Filter by Mercy'));
    await user.click(elements());
    expectChains(container, []);
    expect(screen.getByRole('heading', { name: 'No reports match these filters' })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Focus narrator' })).toHaveValue('Other');
    await user.click(button('Clear matn elements'));
    expect(getGraphNode(container, 'focus:center:Other')).toBeInTheDocument();
    await user.click(elements());
    await user.click(button('Filter by Mercy'));
    await importJson(container, bundleToJson({ ...bundle, title: 'Replacement' }));
    await waitFor(() => expectChains(container, [1, 2, 3, 4]));
  });

  it('keeps filters active while collapsed, isolates Matns, and preserves a hidden report draft', async () => {
    const { user, container } = await setup();
    fireEvent.pointerDown(getGraphNode(container, 'm:plain'), { button: 0 });
    const statement = screen.getByPlaceholderText('The report statement');
    await user.type(statement, ' Draft');
    await user.click(elements());
    await user.click(button('Filter by Mercy'));
    await user.keyboard('{Escape}');
    expect(elements()).toHaveFocus();
    expect(container.querySelectorAll('.graph-svg .selected')).toHaveLength(0);
    expect(statement).toHaveValue('No highlights. Draft');
    await user.click(button(/^Filters/));
    expect(screen.queryByRole('searchbox', { name: 'Search narrators' })).not.toBeInTheDocument();
    expectChains(container, [2, 4]);

    await user.click(button('Matns'));
    expect(button('Filter by Mercy')).toHaveAttribute('aria-pressed', 'false');
    await user.click(button('Transmission graph'));
    expectChains(container, [2, 4]);
    await user.click(button(/^Filters/));
    await user.click(button('Clear filters'));
    expect(getGraphNode(container, 'm:plain')).toHaveClass('selected');
    expect(statement).toHaveValue('No highlights. Draft');
  });

  it('updates matches after saving highlights and drops filters for deleted labels', async () => {
    const { user, container } = await setup();
    await user.click(elements());
    await user.click(button('Filter by Justice'));
    await user.click(elements());
    fireEvent.pointerDown(getGraphNode(container, 'm:justice'), { button: 0 });
    await user.click(within(container.querySelector<HTMLElement>('.highlight-chip-list')!).getByRole('button', { name: 'Remove' }));
    expectChains(container, [3, 4]);
    await user.click(button('Save Changes'));
    expectChains(container, [4]);

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(button(/Options/));
    const row = screen.getByText('Justice', { selector: '.shared-legend-label' }).parentElement!;
    await user.click(within(row).getByRole('button', { name: 'Remove' }));
    expectChains(container, [1, 2, 3, 4]);
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('keeps filtered drags out of the saved layout and exports all reports', async () => {
    const { user, container } = await setup();
    const position = () => getGraphNode(container, 'n:Root').getAttribute('transform');
    const original = position();
    await user.click(elements());
    await user.click(button('Filter by Mercy'));
    await user.click(elements());
    const filtered = position();
    fireEvent.pointerDown(getGraphNode(container, 'n:Root'), { button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 150, clientY: 140 });
    fireEvent.pointerMove(window, { clientX: 230, clientY: 220 });
    fireEvent.pointerUp(window, { clientX: 230, clientY: 220 });
    expect(position()).not.toEqual(filtered);

    const download = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:graph-export');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await user.click(button(/Options/));
    await user.click(button('Export JSON'));
    const exported = JSON.parse(await (download.mock.calls[0][0] as Blob).text());
    expect(exported.reports).toEqual(reports);
    expect(exported.nodePositions).toEqual(bundle.nodePositions);
    await user.click(button('Clear filters'));
    expect(position()).toEqual(original);
  });
});
