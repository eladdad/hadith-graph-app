import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { bundleToJson } from '../src/bundle';
import { getNarratorNodeIdForReport } from '../src/graph';
import { getGraphNode, importJson, makeBundle, makeReport } from './helpers';

const reports = [
  makeReport('a', ['Root', 'Left', 'Shared', 'Final'], 'First wording.'),
  makeReport('b', ['Root', 'Right', 'Shared', 'Final'], 'Second wording.'),
];
const locations = ['Medina', 'The eastern districts of Damascus'];
const bundle = makeBundle(reports, { narratorLocations: { Shared: locations } });

afterEach(() => vi.restoreAllMocks());

async function setup() {
  const user = userEvent.setup();
  const { container } = render(<App />);
  await importJson(container, bundleToJson(bundle));
  await waitFor(() => expect(getGraphNode(container, 'n:Shared')).toBeInTheDocument());
  const sidebar = within(screen.getByRole('complementary'));
  const collector = () => sidebar.getByRole('checkbox', { name: 'Collector' });
  const focus = screen.getByRole('combobox', { name: 'Focus narrator' });
  return { user, container, sidebar, collector, focus };
}

describe('narrator sidebar', () => {
  it('shows the selected narrator and full locations without focusing, then clears on canvas or report selection', async () => {
    const { user, container, sidebar, collector, focus } = await setup();
    await user.click(getGraphNode(container, 'n:Shared'));
    expect(sidebar.getByText('Shared')).toBeVisible();
    for (const location of locations) expect(sidebar.getByText(location, { exact: false })).toBeVisible();
    expect(collector()).not.toBeChecked();
    expect(focus).toHaveValue('');

    await user.click(container.querySelector('.graph-svg')!);
    expect(sidebar.queryByRole('checkbox', { name: 'Collector' })).not.toBeInTheDocument();
    expect(getGraphNode(container, 'n:Shared')).not.toHaveClass('selected');

    await user.click(getGraphNode(container, 'n:Shared'));
    await user.click(getGraphNode(container, 'm:b'));
    expect(sidebar.getByPlaceholderText('The report statement')).toHaveValue('Second wording.');
    expect(sidebar.queryByRole('checkbox', { name: 'Collector' })).not.toBeInTheDocument();
  });

  it('opens a linked report and distinguishes clicking its narrator from dragging the selected chain', async () => {
    const { user, container, sidebar, collector } = await setup();
    const node = getGraphNode(container, 'n:Shared');
    await user.click(node);
    expect(sidebar.getByText('Left')).toBeInTheDocument();
    expect(sidebar.getByText('Right')).toBeInTheDocument();
    expect(sidebar.getByText('Final')).toBeInTheDocument();
    await user.click(sidebar.getByRole('button', { name: 'Open report #2' }));
    const statement = sidebar.getByPlaceholderText('The report statement');
    await user.type(statement, ' Unsaved.');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    fireEvent.pointerDown(node, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { clientX: 30, clientY: 30 });
    fireEvent.pointerMove(window, { clientX: 60, clientY: 60 });
    fireEvent.pointerUp(window, { clientX: 60, clientY: 60 });
    expect(confirm).not.toHaveBeenCalled();
    expect(getGraphNode(container, 'm:b')).toHaveClass('selected');

    await user.click(node);
    expect(confirm).toHaveBeenCalledOnce();
    expect(statement).toHaveValue('Second wording. Unsaved.');
    confirm.mockReturnValue(true);
    await user.click(node);
    expect(collector()).not.toBeChecked();
    expect(node).toHaveClass('selected');
    expect(getGraphNode(container, 'm:b')).not.toHaveClass('selected');
  });

  it('shows only matching report numbers and preserves a new draft while inspecting a filtered narrator', async () => {
    const { user, container, sidebar, collector } = await setup();
    const filtered = {
      ...bundle,
      highlightLegend: [{ id: 'label', label: 'Ending', color: '#ff0000' }],
      reports: [reports[0], { ...reports[1], matnHighlights: [{ id: 'h', legendId: 'label', start: 0, end: 6 }] }],
    };
    await importJson(container, bundleToJson(filtered));
    await user.click(await screen.findByRole('button', { name: 'Matn elements' }));
    await user.click(screen.getByRole('button', { name: 'Filter by Ending' }));
    await user.type(sidebar.getByPlaceholderText('The report statement'), 'Unfinished draft');
    await user.click(getGraphNode(container, 'n:Shared'));
    expect(sidebar.queryByRole('button', { name: 'Open report #1' })).toBeNull();
    expect(sidebar.getByRole('button', { name: 'Open report #2' })).toBeInTheDocument();
    expect(sidebar.queryByText('Left')).toBeNull();
    await user.click(collector());
    await user.click(sidebar.getByRole('button', { name: 'Close narrator details' }));
    expect(sidebar.getByPlaceholderText('The report statement')).toHaveValue('Unfinished draft');
  });

  it('inspects a source without changing the focused narrator or its collector setting', async () => {
    const { user, container, sidebar, collector, focus } = await setup();
    await user.selectOptions(focus, 'Shared');
    await user.click(getGraphNode(container, 'focus:source:Left'));
    expect(sidebar.getByText('Left')).toBeVisible();
    await user.click(collector());
    expect(collector()).toBeChecked();
    expect(focus).toHaveValue('Shared');
    expect(screen.getByRole('checkbox', { name: /Collector/ })).toBe(collector());
    await user.click(getGraphNode(container, 'focus:center:Shared'));
    expect(collector()).not.toBeChecked();
    await user.click(getGraphNode(container, 'focus:student:Final'));
    expect(sidebar.getByText('Final')).toBeVisible();
    expect(collector()).toBeChecked();
    await user.click(sidebar.getByRole('button', { name: 'Open report #1' }));
    expect(sidebar.getByPlaceholderText('The report statement')).toHaveValue('First wording.');
  });

  it('keeps the same narrator open across splitting and merging, and exports the collector override', async () => {
    const { user, container, sidebar, collector, focus } = await setup();
    await user.click(getGraphNode(container, 'n:Shared'));
    await user.click(collector());
    expect(collector()).toBeChecked();
    expect(sidebar.getByText('Shared')).toBeVisible();
    expect(container.querySelector('[data-node-id="n:Shared"]')).not.toBeInTheDocument();
    const splitIds = reports.map((report) => getNarratorNodeIdForReport(report, 2, 'merged', new Set(['Shared'])));
    for (const id of splitIds) expect(getGraphNode(container, id)).toBeInTheDocument();

    const download = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:narrator-export');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await user.click(sidebar.getByRole('button', { name: /Options/ }));
    await user.click(sidebar.getByRole('button', { name: 'Export JSON' }));
    const exported = JSON.parse(await (download.mock.calls[0][0] as Blob).text());
    expect(exported.collectorOverrides).toEqual({ Shared: true });
    expect(exported.narratorLocations).toEqual(bundle.narratorLocations);

    await user.click(collector());
    expect(collector()).not.toBeChecked();
    expect(sidebar.getByText('Shared')).toBeVisible();
    expect(getGraphNode(container, 'n:Shared')).toBeInTheDocument();
    expect(focus).toHaveValue('');
  });

  it('changes an inferred final collector in Trie while keeping a different narrator focused', async () => {
    const { user, container, sidebar, collector, focus } = await setup();
    await user.click(screen.getByRole('button', { name: 'Trie' }));
    await user.selectOptions(focus, 'Root');
    await user.click(screen.getByRole('button', { name: 'Complete reports' }));
    const finalIds = reports.map((report) => getNarratorNodeIdForReport(report, 3, 'trie'));
    await user.click(getGraphNode(container, finalIds[0]));
    expect(sidebar.getByText('Final')).toBeVisible();
    expect(collector()).toBeChecked();
    await user.click(collector());
    expect(collector()).not.toBeChecked();
    expect(focus).toHaveValue('Root');
    for (const id of finalIds) expect(getGraphNode(container, id)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Merged' }));
    expect(getGraphNode(container, 'n:Final')).toBeInTheDocument();
    expect(getGraphNode(container, 'n:Root')).toBeInTheDocument();
  });
});
