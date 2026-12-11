# Reading Tabs — Quick Usage Guide

## 1. Using the Reading Status Tabs

Right above your Zotero item list, you'll see six soft-tinted pill tabs:

- **All** — Every item in the current view
- **Not read** *(slate)* — Items without a reading status (the default for your existing library)
- **To Read** *(blue)* — Queued items you plan to read next
- **Reading** *(amber)* — Items currently in progress
- **Read** *(emerald)* — Finished items
- **Textbooks** *(purple)* — Textbooks and reference books kept separate from your paper queue

### Helpful Tab Behaviors
- **Live Collection Counts & Progress Bar**: Badge numbers count regular items (journal articles, books, conference papers, etc.) in your current Library, Collection, Saved Search, or Unfiled view—excluding child PDF attachments and standalone notes. On the right end of the bar, a subtle two-segment progress bar (**emerald** for *Read*, **amber** for *Reading*) and `% read` label show how far through the current folder you are (hover for the full breakdown across all statuses).
- **Sticky Across Folders**: If you click **Reading** (or **Textbooks**) and then click through different Collections in the left sidebar, that tab stays active so you can quickly check matching items per project.
- **Zotero 10 Multi-Collection Support**: Hold `Ctrl` (Windows/Linux) or `Cmd` (macOS) to select multiple collections at once—counts automatically reflect the deduplicated union across all selected folders.
- **Auto-Hide in Special Views**: The tab bar hides automatically in **Trash**, **RSS Feeds**, and **Duplicate Items**.
- **Keyboard Navigation**: When a tab is focused, press `←` / `→`, `Home`, or `End` to move between tabs.

---

## 2. Changing an Item's Reading Status

All status updates are **strictly manual** (opening a PDF never changes your status unexpectedly). You have three ways to update items:

### Option A: One-Click Cycling in the Item List (`Status` Column)
1. If you don't see the **Status** column yet, **right-click any column header** (such as *Title* or *Creator*) and check **Status**.
2. **Click the colored pill** on any row to cycle through your reading workflow:
   `Not read → To Read → Reading → Read → Not read`
   *(To keep normal paper cycling fast, **Textbook** is intentionally excluded from the click-cycle—assign it via the right-click menu below. Clicking an existing **Textbook** pill resets it to **Not read**.)*
3. Click the **Status** column header to sort items in order (*Not read*, *To Read*, *Reading*, *Read*, *Textbook*).

### Option B: Bulk Updates via Right-Click Menu (Required for Textbooks)
1. Select one or more items (`Ctrl`-click or `Shift`-click).
2. **Right-click** → **Reading Status** → choose **Not read**, **To Read**, **Reading**, **Read**, or **Textbook**.
3. A checkmark indicates when all currently selected items share that status.

### Option C: Inside the PDF Reader Toolbar
When reading an item in Zotero's built-in PDF/EPUB Reader tab, a compact colored status pill appears in the reader toolbar. Click it anytime to cycle `Not read → To Read → Reading → Read → Not read` without leaving the paper—your Library tabs, counts, and progress bar stay synced automatically in both directions.

---

## 3. Setting Up the Textbooks Tab

Because **Textbook** is not part of the one-click status cycle, items won't appear under **Textbooks** until you mark them. To set up your textbooks in a few seconds:

1. In Zotero, navigate to your Library or a Collection and select the textbooks you want to group (tip: sort by the **Item Type** column or search for your books, then `Ctrl`-click or `Shift`-click to select them all at once).
2. **Right-click** the selected items → **Reading Status** → **Textbook**.
3. Each selected item immediately gets a purple **Textbook** pill and appears under the **Textbooks** tab (and is removed from **Not read**).

You can also mark an item manually at any time by adding `Read_Status: Textbook` (or `Read_Status: Textbooks`) on its own line in Zotero's **Extra** field.

---

## 4. How Statuses Are Stored & Synced

- Statuses are saved in each item's **Extra** field as `Read_Status: To Read`, `Read_Status: Reading`, `Read_Status: Read`, or `Read_Status: Textbook` (all other lines in **Extra**—such as DOIs, arXiv IDs, or BibTeX citation keys—are preserved untouched).
- Setting an item back to **Not read** cleanly removes the `Read_Status:` line so unread items have zero metadata clutter.
- Because **Extra** is a native Zotero field, your reading statuses **sync automatically via Zotero Sync** across all devices without adding clutter to your Tags pane, and remain compatible with *Zotero Reading List*.

---

## 5. Customizing Colors, Labels & Rebuilding

Want to tweak the look later?

1. **Colors, pill shapes, or spacing**: Edit `addon/chrome/content/styles/reading-tabs.css` (Light and Dark mode color tokens are grouped right at the top under `:root`).
2. **Tab or menu text**: Edit `addon/locale/en-US/zotero-reading-tabs.ftl` (and `STATUS_LABELS` in `src/types.ts` for the table pills).
3. **Rebuild the `.xpi`**:
   ```powershell
   npm test
   npm run build
   ```
4. Reinstall `dist/zotero-reading-tabs.xpi` in Zotero via **Tools → Plugins → ⚙ → Install Plugin From File…**
