# Hadith Graph App

https://www.hadith-graph.com

The app lets you model isnad relationships as a directed acyclic graph, highlight matn passages, and export these graphs to a JSON file. In modern hadith studies in Western academia, building hadith graphs is usually done as part of ICMA (Isnād-cum-matn analysis), a process that seeks to determine when a certain tradition went into circulation.

## Features

- Create a new in-memory bundle, load the bundled example graph, and import/export `.hadith-graph.json` files.
- Add, edit, delete, and duplicate reports with an isnad chain plus matn text.
- Designate any narrator as a collector, or reverse the setting. In Merged, collectors have a separate node per report; other narrators share one node across reports. Names appearing last in an isnad with at least two names default to collector mode. A one-name isnad alone does not make its authority a collector.
- Switch between Merged and Trie representations in the full graph and Complete reports focus view. Trie shares common chain prefixes (including identical endpoints) and separates later occurrences after paths diverge; matns stay report-specific.
- Automatically rebuild the graph after every report change.
- Prevent narrator cycles during report edits and bundle import.
- Drag nodes to refine layout and snap them to nearby horizontal or vertical anchor lines.
- Resize matn nodes horizontally and persist custom widths in the bundle.
- Highlight normalized matn text with a shared legend of reusable labels and colors.
- Switch to **Matns** to read full matn texts, their isnads, and highlights together, ordered by highlight similarity or original bundle order.
- Choose **Matn order** in the graph: **Default** groups cards by their transmission branches, while **By elements/highlights** groups similar annotations from left to right.
- Remove legend entries globally and automatically clear matching highlights from reports.
- Show full wrapped matn text when zoomed in and compact highlight markers when zoomed far out. Once text collapses, the markers keep their screen size as you zoom out further.
- Select a report from the graph or the right sidebar and keep its graph nodes, list card, and edges highlighted together.
- Add per-report notes from selected matn nodes and keep URLs clickable in note view.
- Adjust narrator and matn font sizes independently.
- Toggle light and dark theme.

## Graph Controls

Choose a name in **Focus narrator** or double-click a narrator to focus on one person. Use **Include narrator** to add more names. The graph shows each report whose isnad contains **any** included name, even if several names match. **Exclude narrator** hides every report containing any excluded name, including reports that also match an included name. You can start with exclusions alone.

For example, include A and B and exclude C to see reports with A, B, or both, provided C appears nowhere in the chain. Remove a name with **×** or choose **All reports** to clear both lists.

With one included narrator, **Sources & students** shows their immediate connections after exclusions. Multiple included narrators or exclusions alone use **Complete reports**. The graph keeps the original report numbers. Filtering leaves the Matns view, saved full graph layout, and exported bundle unchanged.

Use the **Matns** button in the header for a text-only comparison view. By default, it places reports with shared highlight labels and similar proportions of highlighted text next to one another. Reports without highlights appear last. This compares the saved highlight annotations; it does not infer textual or semantic similarity. Choose **Bundle order** to restore the original reading order. Report numbers stay the same in either order, and selecting a report number opens the existing editor. Switching views preserves the graph layout.

In Matns, select labels under **Filter by matn elements**, then use **Match elements** to choose **All selected elements** (AND, the default) or **Any selected element** (OR). Label counts show how many reports in the full bundle contain each element. Use **Hide elements** to collapse the panel and **Show elements** to reopen it; selected filters and the matching mode remain active while the panel is hidden. **Clear filters** restores all reports and remains available while active filters are hidden. Filtering preserves report numbers and the chosen order; it does not change the bundle or graph.

In **Transmission graph**, open **Matn elements** and pick one or more highlight labels. The graph shows the chains, matns, and report counts for matching reports. **Match elements** works as in Matns, with separate selections for each view. You can also focus a narrator to explore just their matching reports. When both filters are active, **Clear focus** keeps your element filters and **Clear elements** keeps the narrator focus.

Use **Filters** to hide or show the entire filter row without changing the results. Filtered layouts are temporary. Clearing the filters restores the full graph's positions, and **Export JSON** always includes the entire bundle.

The graph's **Matn order** menu offers **Default** and **By elements/highlights** in merged, trie, and complete-report focus views. Highlight ordering uses the same similarity measure as the Matns view and can increase edge crossings. Switching back to Default restores the original automatic or saved layout. Manual adjustments in the highlight-ordered view last for the session and stay separate from the default positions exported in the bundle. Saving report or highlight changes reapplies the similarity order.

- Multi-select with box drag on empty canvas.
- Add to the selection with `Ctrl`/`Cmd`/`Shift` + left click.
- Add to the selection with `Ctrl`/`Cmd`/`Shift` + box drag on empty canvas.
- Drag any selected node to move the full selection together.
- Use Auto-arrange to replace saved positions in the current graph view with the automatic layout. Restore saved layout brings the previous arrangement back.
- Click a narrator to see their recorded locations, sources, students, and report numbers in the sidebar. These connections and numbers reflect the current graph filters. Select a report number to edit it, or close the narrator details to return to the report form.
- Toggle **Collector** in the sidebar to give that narrator a separate node per report in Merged. Turn it off to merge their occurrences, including final positions. This setting applies to the entire bundle and leaves Trie unchanged. Use **Export JSON** to save it.
- Double-click a narrator node or use **Focus narrator** to explore their reports.
- Use Merged / Trie to change the graph representation. The choice does not change reports, numbering, notes, or highlights; Sources & students keeps its local layout.
- Scroll over the canvas to zoom in or out around the pointer.
- Pan by holding the right mouse button. Middle mouse button panning is also supported.
- Click a matn node to select the whole report in the graph, highlight its edges, and open it in the editor.
- Click a report in the right sidebar to select all nodes for that report in the graph and highlight its edges.
- Click the selected matn node's note card to add or edit notes for that report.
- Drag the left or right resize handles on a selected matn node to change its width.

## Bundle Format

The app imports and exports a versioned JSON bundle. The `format` and `version` fields identify the schema, while older optional fields are still accepted and normalized on import.

```json
{
  "format": "hadith-graph-bundle",
  "version": 1,
  "title": "My Hadith Bundle",
  "createdAt": "2026-03-24T18:00:00.000Z",
  "updatedAt": "2026-03-24T18:10:00.000Z",
  "reports": [
    {
      "id": "report-uuid",
      "isnad": ["Narrator A", "Narrator B", "Narrator C"],
      "matn": "The report statement",
      "matnHighlights": [
        {
          "id": "highlight-1",
          "legendId": "theme-mercy",
          "start": 4,
          "end": 10
        }
      ],
      "note": "Primary source: https://sunnah.com/bukhari:1",
      "createdAt": "2026-03-24T18:05:00.000Z"
    }
  ],
  "collectorOverrides": {
    "Narrator B": true,
    "Narrator C": false
  },
  "narratorLocations": {
    "Narrator A": ["Medina"],
    "Narrator B": ["Mecca", "Yemen"]
  },
  "highlightLegend": [
    {
      "id": "theme-mercy",
      "label": "Mercy",
      "color": "#f59e0b"
    }
  ],
  "nodePositions": {
    "n:Narrator A": { "x": 120, "y": 100 },
    "n:Narrator C": { "x": 120, "y": 340 },
    "m:report-uuid": { "x": 680, "y": 520 }
  },
  "nodeWidths": {
    "m:report-uuid": 420
  },
  "fontSizes": {
    "narrator": 13,
    "matn": 12
  }
}
```

Bundle rules:

- `reports[].isnad` must contain at least one non-empty narrator string after trimming.
- `reports[].matn` is normalized on import and cannot be empty.
- `reports[].note` is optional; missing notes default to an empty string and note whitespace is normalized.
- `reports[].matnHighlights` reference `highlightLegend[].id` values through `legendId`.
- Highlight ranges are sanitized on import: invalid, unknown, empty, or overlapping ranges are dropped.
- Optional `collectorOverrides` maps narrator names to booleans: `true` uses collector mode and `false` uses a shared node. Missing entries default to collector mode only for names appearing last in an isnad with at least two names. A one-name isnad does not assign collector status: its authority stays shared unless explicitly designated as a collector or also appearing last in a longer chain. Explicit settings survive adding or editing reports and import/export.
- Optional `narratorLocations` maps each narrator's name as written in the isnad to an array of city or region names. The graph shows the locations below the narrator's name in array order. Import trims whitespace and removes duplicate locations.
- `nodePositions` keys use `n:<narrator name>` for shared narrator nodes, `c:<report id>` for a final collector, `cn:<encoded [report id, narrator index]>` for an intermediate collector, and `m:<report id>` for matn nodes. Changing a narrator’s collector setting releases its merged positions for automatic placement while preserving unrelated nodes and Trie positions.
- Optional `trieNodePositions` stores the Trie arrangement separately. Trie narrator IDs encode their complete chain prefix; matn IDs remain `m:<report id>`. Position maps survive import/export independently.
- `nodeWidths` currently applies to matn nodes. Width values are clamped to the app's supported range.
- `fontSizes.narrator` and `fontSizes.matn` are clamped to the supported range of `10` to `24`. The defaults are `13` and `12`.
- Bundles that would introduce a narrator cycle are rejected during import.

Compatibility notes:

- Older bundles that omit `collectorOverrides`, `highlightLegend`, `matnHighlights`, `note`, `nodePositions`, `nodeWidths`, or `fontSizes` still load.
- Missing `title`, `createdAt`, `updatedAt`, report `id`, and report `createdAt` values are regenerated or defaulted during import.
- Invalid legend colors fall back to a safe default color.
- Older saved collector positions that used `n:<name>` instead of `c:<report id>` still load.
- Older saved matn node keys that used `r:<report id>` still load, but current exports always use `m:<report id>`.

## draw.io Conversion

The repository includes a helper script that converts a saved bundle into a `.drawio` file for diagrams.net:

```bash
python3 drawio_graph_conversion/bundle_to_drawio.py my-bundle.hadith-graph.json -o my-bundle.drawio
```

The converter reads the same bundle schema and carries over saved node positions, matn widths, font sizes, and matn highlight colors.

## Run Locally

### Automatic layout

The automatic layout works from the bottom upward. It reserves collector and
matn columns first, then positions narrators above their students, choosing a
new horizontal row order from those descendant positions. Private transmission
chains stay aligned, and node and card widths determine the required spacing.
Cards share a top edge where space permits and stack when a shared or pinned
collector leaves insufficient room. The vertical spacing control adjusts the
gap between narrator layers.

All recorded transmission edges remain visible. When a direct connection also
has a longer route through other narrators, that direct edge is treated as a
secondary connection for placement. Shared students can still require a
compromise between centering and keeping neighboring narrators separated.

By elements/highlights keeps matn cards in the same similarity order as the Matns
reading view. Their measured sizes and collector connections participate in the
layout, so narrator branches follow the ordered card row and private chains can
stay aligned with their cards.

Merged and Trie graphs, including Complete reports focus views, use this layout.
Sources & students keeps its compact local layout. Load Example Graph uses
automatic placement. Saved node positions in imported graphs still
take precedence; Auto-arrange replaces them in the current view, and Restore
saved layout brings the previous arrangement back. The layout runs locally in
the browser without an external engine or an initialization step.

```bash
cd hadith-graph-app
npm install
npm run dev
```

Then open the local Vite URL shown in your terminal.

## Test

```bash
npm run test:run
```

## Notes

- Bundles are stored by explicit import/export only; there is no built-in filesystem persistence layer.
- The right sidebar includes quick actions for starting a fresh report, editing a report, and using an existing report as a template for a new one.
