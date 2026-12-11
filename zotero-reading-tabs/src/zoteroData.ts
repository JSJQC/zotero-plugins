import { parseReadingStatus, writeReadingStatus } from "./statusStore.ts";
import type {
  QuickSearchMode,
  QuickSearchQuery,
  ReadingStatus,
  TabKey,
  ZoteroCollection,
  ZoteroItem,
  ZoteroPane,
  ZoteroSearch,
} from "./types.ts";

/**
 * Reads the current ReadingStatus of a Zotero item from its `Extra` field.
 */
export function getItemReadingStatus(item: ZoteroItem): ReadingStatus {
  try {
    const extra = item.getField("extra") ?? "";
    return parseReadingStatus(extra);
  } catch {
    return "not-read";
  }
}

/**
 * Atomically updates the reading status for one or more regular Zotero items.
 * Returns the number of items actually modified.
 */
export async function setItemsReadingStatus(
  items: ZoteroItem[],
  status: ReadingStatus,
): Promise<number> {
  const regularItems = items.filter((item) => item && item.isRegularItem());
  if (regularItems.length === 0) {
    return 0;
  }

  const pending: Array<{ item: ZoteroItem; nextExtra: string }> = [];
  for (const item of regularItems) {
    const currentExtra = item.getField("extra") ?? "";
    const nextExtra = writeReadingStatus(currentExtra, status);
    if (nextExtra !== currentExtra) {
      pending.push({ item, nextExtra });
    }
  }

  if (pending.length === 0) {
    return 0;
  }

  if (pending.length === 1) {
    const only = pending[0]!;
    only.item.setField("extra", only.nextExtra);
    await only.item.saveTx();
    return 1;
  }

  await Zotero.DB.executeTransaction(async () => {
    for (const { item, nextExtra } of pending) {
      item.setField("extra", nextExtra);
      await item.save();
    }
  });

  return pending.length;
}

/**
 * Collects regular items in a collection, optionally including subcollections
 * when Zotero's `recursiveCollections` preference is enabled.
 */
function collectCollectionItems(
  collection: ZoteroCollection,
  recursive: boolean,
  seen: Map<number, ZoteroItem>,
): void {
  const direct = collection.getChildItems(false, false) ?? [];
  for (const item of direct) {
    if (item.isRegularItem() && !item.deleted) {
      seen.set(item.id, item);
    }
  }

  if (!recursive) {
    return;
  }

  const subcollections = collection.getChildCollections(false, false) ?? [];
  for (const child of subcollections) {
    collectCollectionItems(child, true, seen);
  }
}

/**
 * Returns the regular items belonging to the currently selected Zotero view
 * (Library, Group Library, Collection, Saved Search, Unfiled, or Publications).
 *
 * Returns `null` for non-paper views (Trash, RSS Feeds, Duplicates, Headers)
 * to signal that the reading tabs bar should be hidden.
 */
export async function getScopedRegularItems(
  zoteroPane: ZoteroPane | null | undefined,
): Promise<ZoteroItem[] | null> {
  if (!zoteroPane) {
    return null;
  }

  const row = zoteroPane.getCollectionTreeRow?.();
  if (!row) {
    return null;
  }

  // Hide reading tabs in Trash, RSS Feeds, Duplicates, and non-library header rows
  if (
    row.isTrash?.() ||
    row.isFeed?.() ||
    row.isFeeds?.() ||
    row.isDuplicates?.() ||
    row.isHeader?.() ||
    row.isShare?.()
  ) {
    return null;
  }

  const libraryID = zoteroPane.getSelectedLibraryID();

  // 1. Single or Multi-Collection view (Zotero 10+ supports multi-collection selection)
  let selectedCollections: ZoteroCollection[] = [];
  if (typeof zoteroPane.getSelectedCollections === "function") {
    selectedCollections = (zoteroPane.getSelectedCollections() ?? []).filter(Boolean);
  }
  if (selectedCollections.length === 0) {
    const singleCollection = zoteroPane.getSelectedCollection?.();
    if (singleCollection) {
      selectedCollections = [singleCollection];
    }
  }
  if (selectedCollections.length > 0) {
    const recursive = Boolean(Zotero.Prefs.get("recursiveCollections"));
    const byId = new Map<number, ZoteroItem>();
    for (const collection of selectedCollections) {
      collectCollectionItems(collection, recursive, byId);
    }
    return Array.from(byId.values());
  }

  // 2. Saved Search view (Zotero 10 uses getSelectedSavedSearch; fallback to row.ref)
  const savedSearch =
    (typeof zoteroPane.getSelectedSavedSearch === "function"
      ? zoteroPane.getSelectedSavedSearch()
      : null) ||
    (typeof zoteroPane.getSelectedSearch === "function"
      ? zoteroPane.getSelectedSearch()
      : null) ||
    (row.isSearch?.() ? (row.ref as ZoteroSearch | undefined) : null);

  if (savedSearch && typeof savedSearch.search === "function") {
    const ids = await savedSearch.search();
    if (ids.length === 0) {
      return [];
    }
    const items = await Zotero.Items.getAsync(ids);
    return items.filter((item) => item && item.isRegularItem() && !item.deleted);
  }

  // 3. Unfiled Items view
  if (row.isUnfiled?.()) {
    const search = new Zotero.Search({ libraryID });
    search.libraryID = libraryID;
    search.addCondition("unfiled", "true");
    const ids = await search.search();
    if (ids.length === 0) {
      return [];
    }
    const items = await Zotero.Items.getAsync(ids);
    return items.filter((item) => item && item.isRegularItem() && !item.deleted);
  }

  // 4. My Publications view
  if (row.isPublications?.()) {
    const allItems = await Zotero.Items.getAll(libraryID, true, false);
    return allItems.filter(
      (item) => item && item.isRegularItem() && !item.deleted && Boolean(item.inPublications),
    );
  }

  // 5. Library or Group Library root
  const allItems = await Zotero.Items.getAll(libraryID, true, false);
  return allItems.filter((item) => item && item.isRegularItem() && !item.deleted);
}

const QUICK_SEARCH_CONDITION_BY_MODE: Record<QuickSearchMode, string> = {
  titleCreatorYear: "quicksearch-titleCreatorYear",
  fields: "quicksearch-fields",
  everything: "quicksearch-everything",
};

/**
 * Builds the `Zotero.Search` filter passed to `itemsView.setFilter(...)`.
 *
 * Important: In SQLite, `LIKE '%Read_Status: Read%'` also matches
 * `'Read_Status: Reading'`. To avoid prefix collisions:
 * - `"to-read"`: `extra contains "Read_Status: To Read"`
 * - `"reading"`: `extra contains "Read_Status: Reading"`
 * - `"read"`: `extra contains "Read_Status: Read"` AND `extra doesNotContain "Read_Status: Reading"`
 * - `"textbooks"`: `extra contains "Read_Status: Textbook"` (matches both Textbook and Textbooks)
 * - `"not-read"`: excludes Read/Reading, To Read, and Textbook(s)
 *
 * When a Quick Search query is active, it is appended so Quick Search
 * (`Title, Creator, Year`, `All Fields & Tags`, `Everything`) keeps working
 * while a reading status tab is selected.
 */
export function buildStatusSearch(
  tab: TabKey,
  libraryID: number,
  quickSearch?: QuickSearchQuery | null,
): ZoteroSearch | null {
  if (tab === "all") {
    return null;
  }

  const search = new Zotero.Search({ libraryID });
  search.libraryID = libraryID;
  search.addCondition("joinMode", "all");
  // Exclude child item types so PDFs/notes/annotations under Reading/Read parents
  // never match "Not read" and trigger greyed-out parent context rows.
  search.addCondition("itemType", "isNot", "attachment");
  search.addCondition("itemType", "isNot", "note");
  search.addCondition("itemType", "isNot", "annotation");

  if (tab === "to-read") {
    search.addCondition("extra", "contains", "Read_Status: To Read");
  } else if (tab === "reading") {
    search.addCondition("extra", "contains", "Read_Status: Reading");
  } else if (tab === "read") {
    search.addCondition("extra", "contains", "Read_Status: Read");
    search.addCondition("extra", "doesNotContain", "Read_Status: Reading");
  } else if (tab === "textbooks") {
    search.addCondition("extra", "contains", "Read_Status: Textbook");
  } else {
    // "not-read": excludes Read/Reading, To Read, and Textbook(s)
    search.addCondition("extra", "doesNotContain", "Read_Status: Read");
    search.addCondition("extra", "doesNotContain", "Read_Status: To Read");
    search.addCondition("extra", "doesNotContain", "Read_Status: Textbook");
  }

  if (quickSearch) {
    const raw = quickSearch.text.trim();
    const query = raw.startsWith('"') ? raw.slice(1).trim() : raw;
    if (query.length > 0) {
      const condition =
        QUICK_SEARCH_CONDITION_BY_MODE[quickSearch.mode] ?? QUICK_SEARCH_CONDITION_BY_MODE.fields;
      search.addCondition(condition, "contains", query);
    }
  }

  return search;
}
