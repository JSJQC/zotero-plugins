# Reading Tabs — Quick Usage Guide

## 1. Using the Reading Status Tabs

Right above your Zotero item list, you'll see four soft-tinted pill tabs:

- **All** — Every paper in the current view
- **Not read** *(slate)* — Papers without a reading status (the default for your existing library)
- **Reading** *(amber)* — Papers currently in progress
- **Read** *(emerald)* — Finished papers

### Helpful Tab Behaviors
- **Live Collection Counts & Progress Bar**: Badge numbers count regular items (journal articles, books, conference papers, etc.) in your current Library, Collection, Saved Search, or Unfiled view—excluding child PDF attachments and standalone notes. On the right end of the bar, a subtle two-segment progress bar (**emerald** for *Read*, **amber** for *Reading*) and `% read` label show how far through the current folder you are (hover for the exact breakdown).
- **Sticky Across Folders**: If you click **Reading** and then click through different Collections in the left sidebar, the **Reading** tab stays active so you can quickly check active papers per project.
- **Zotero 10 Multi-Collection Support**: Hold `Ctrl` (Windows/Linux) or `Cmd` (macOS) to select multiple collections at once—counts automatically reflect the deduplicated union across all selected folders.
- **Auto-Hide in Special Views**: The tab bar hides automatically in **Trash**, **RSS Feeds**, and **Duplicate Items**.
- **Keyboard Navigation**: When a tab is focused, press `←` / `→`, `Home`, or `End` to move between tabs.

---

## 2. Changing a Paper's Reading Status

All status updates are **strictly manual** (opening a PDF never changes your status unexpectedly). You have two fast ways to update papers:

### Option A: One-Click Cycling in the Item List (`Status` Column)
1. If you don't see the **Status** column yet, **right-click any column header** (such as *Title* or *Creator*) and check **Status**.
2. **Click the colored pill** on any row to cycle it instantly:
   `Not read → Reading → Read → Not read`
3. Click the **Status** column header to sort papers in reading order (*Not read*, *Reading*, *Read*).

### Option B: Bulk Updates via Right-Click Menu
1. Select one or more papers (`Ctrl`-click or `Shift`-click).
2. **Right-click** → **Reading Status** → choose **Not read**, **Reading**, or **Read**.
3. A checkmark indicates when all currently selected papers share that status.

### Option C: Inside the PDF Reader Toolbar
When reading a paper in Zotero's built-in PDF/EPUB Reader tab, a compact colored status pill appears in the reader toolbar. Click it anytime to cycle `Not read → Reading → Read → Not read` without leaving the paper—your Library tabs, counts, and progress bar stay synced automatically in both directions.

---

## 3. How Statuses Are Stored & Synced

- Statuses are saved in each paper's **Extra** field as `Read_Status: Reading` or `Read_Status: Read` (all other lines in **Extra**—such as DOIs, arXiv IDs, or BibTeX citation keys—are preserved untouched).
- Setting a paper back to **Not read** cleanly removes the `Read_Status:` line so unread items have zero metadata clutter.
- Because **Extra** is a native Zotero field, your reading statuses **sync automatically via Zotero Sync** across all devices without adding clutter to your Tags pane, and remain compatible with *Zotero Reading List*.

---

## 4. Customizing Colors, Labels & Rebuilding

Want to tweak the look later?

1. **Colors, pill shapes, or spacing**: Edit `addon/chrome/content/styles/reading-tabs.css` (Light and Dark mode color tokens are grouped right at the top under `:root`).
2. **Tab or menu text**: Edit `addon/locale/en-US/zotero-reading-tabs.ftl` (and `STATUS_LABELS` in `src/types.ts` for the table pills).
3. **Rebuild the `.xpi`**:
   ```powershell
   npm test
   npm run build
   ```
4. Reinstall `dist/zotero-reading-tabs.xpi` in Zotero via **Tools → Plugins → ⚙ → Install Plugin From File…**
