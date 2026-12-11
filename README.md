# Zotero Plugins

A collection of custom plugins for Zotero 7–10.

## Plugins

| Plugin | Version | Compatibility | Description | Docs |
| --- | --- | --- | --- | --- |
| [**Reading Tabs**](./zotero-reading-tabs/) | `0.2.0` | Zotero 7–10 | Adds soft-tinted **All / Not read / Reading / Read** pill tabs with live counts, a reading progress bar, a clickable **Status** column, a bulk right-click menu, and a PDF Reader toolbar pill, synced via the `Extra` field. | [README](./zotero-reading-tabs/README.md) · [Usage](./zotero-reading-tabs/USAGE.md) |

## Quick Build & Install

Each plugin lives in its own subdirectory and can be built independently:

```bash
cd zotero-reading-tabs
npm install
npm run build
```

Then install the generated `.xpi` in Zotero:

1. Open Zotero → **Tools → Plugins** (or **Add-ons**).
2. Click the gear icon (⚙) in the top right → **Install Plugin From File…**
3. Select `zotero-reading-tabs/dist/zotero-reading-tabs.xpi`.

## License

MIT — see [LICENSE](./LICENSE).
