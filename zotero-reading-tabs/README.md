# Zotero Reading Tabs

A custom Zotero 7–10 plugin that adds an attractive, Notion/Linear-style soft-tinted pill tab bar (**All | Not read | To Read | Reading | Read | Textbooks**) with live item counts directly above Zotero's main item list.

## Features

- **Styled Pill Tab Bar & Progress Indicator**: Soft-tinted tabs (`All`, `Not read`, `To Read`, `Reading`, `Read`, `Textbooks`) with inline SVG icons, live tabular count badges, a two-segment collection reading progress bar (`% read` + breakdown tooltip), keyboard arrow navigation, and automatic Zotero Light & Dark mode support.
- **Sticky Collection Filtering**: Counts and filtering dynamically scope to whichever Library, Collection, Saved Search, or Unfiled view is selected—keeping your active status tab sticky when jumping between collections, and automatically hiding the bar in Trash / RSS Feeds / Duplicates.
- **Zero-Clutter Syncing (`Extra` Field)**: Stores `Read_Status: To Read`, `Read_Status: Reading`, `Read_Status: Read`, or `Read_Status: Textbook` in each item's `Extra` field (omitting the line for `Not read`), so statuses sync natively via Zotero Sync without cluttering your Tags pane and remain compatible with *Zotero Reading List*.
- **Strictly Manual Status Controls**:
  - **Clickable Status Column**: Styled badge pill right inside the item list—click any item's pill to cycle `Not read → To Read → Reading → Read → Not read`, or click the column header to sort.
  - **Bulk Right-Click Context Menu**: Select one or more items → right-click → **Reading Status** → choose **Not read**, **To Read**, **Reading**, **Read**, or **Textbook** (the quickest way to set up your **Textbooks** tab).
  - **PDF Reader Toolbar Pill**: Compact click-to-cycle status pill right inside Zotero's built-in PDF/EPUB Reader toolbar, live-synced in both directions with the Library view.

## Commands

```powershell
npm install         # Install dev dependencies (TypeScript, esbuild, fflate)
npm run typecheck   # Strict TypeScript check
npm test            # Run unit tests
npm run build       # Bundle bootstrap.js and build dist/zotero-reading-tabs.xpi
```

## Installing in Zotero 7–10

1. Run `npm install` and `npm run build` to generate `dist/zotero-reading-tabs.xpi`.
2. Open Zotero → **Tools → Plugins** (or **Add-ons**).
3. Click the gear icon (⚙) in the top right → **Install Plugin From File…**
4. Select `dist/zotero-reading-tabs.xpi`.
5. To display the clickable status badges in your item list, right-click the item list column header and enable **Status** if it isn't shown by default.

For detailed usage and customization tips, see [USAGE.md](./USAGE.md).
