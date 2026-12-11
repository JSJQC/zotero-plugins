export type ReadingStatus = "not-read" | "to-read" | "reading" | "read" | "textbooks";

export type TabKey = "all" | ReadingStatus;

export type QuickSearchMode = "titleCreatorYear" | "fields" | "everything";

export interface QuickSearchQuery {
  text: string;
  mode: QuickSearchMode;
}

export interface StatusCounts {
  all: number;
  "not-read": number;
  "to-read": number;
  reading: number;
  read: number;
  textbooks: number;
}

export interface ReadingProgress {
  readPercent: number;
  readingPercent: number;
  displayPercent: number;
  total: number;
  tooltip: string;
}

export interface TabDefinition {
  key: TabKey;
  label: string;
  l10nId: string;
}

export const PLUGIN_ID = "reading-tabs@zotero.local";
export const COLUMN_DATA_KEY = "zrtReadingStatus";
export const FILTER_ID = "zotero-reading-tabs";
export const TAB_BAR_ID = "zrt-tab-bar";
export const STYLESHEET_ID = "zrt-reading-tabs-style";
export const FTL_FILENAME = "zotero-reading-tabs.ftl";

export const STATUS_LABELS: Record<ReadingStatus, string> = {
  "not-read": "Not read",
  "to-read": "To Read",
  reading: "Reading",
  read: "Read",
  textbooks: "Textbook",
};

export const TAB_DEFINITIONS: readonly TabDefinition[] = [
  { key: "all", label: "All", l10nId: "zrt-tab-all" },
  { key: "not-read", label: "Not read", l10nId: "zrt-tab-not-read" },
  { key: "to-read", label: "To Read", l10nId: "zrt-tab-to-read" },
  { key: "reading", label: "Reading", l10nId: "zrt-tab-reading" },
  { key: "read", label: "Read", l10nId: "zrt-tab-read" },
  { key: "textbooks", label: "Textbooks", l10nId: "zrt-tab-textbooks" },
] as const;

/* ==========================================================================
   Minimal Ambient Types for Zotero 7 & 8 Runtime APIs
   ========================================================================== */

export interface ZoteroItem {
  id: number;
  key: string;
  libraryID: number;
  deleted?: boolean;
  inPublications?: boolean;
  parentID?: number | false;
  parentItem?: ZoteroItem | false;
  isRegularItem(): boolean;
  getField(field: string, unformatted?: boolean, includeBaseMapped?: boolean): string;
  setField(field: string, value: string): void;
  save(options?: Record<string, unknown>): Promise<number>;
  saveTx(options?: Record<string, unknown>): Promise<number>;
}

export interface ZoteroCollection {
  id: number;
  key: string;
  libraryID: number;
  getChildItems(idsOnly?: boolean, includeDeleted?: boolean): ZoteroItem[];
  getChildCollections(idsOnly?: boolean, includeDeleted?: boolean): ZoteroCollection[];
}

export interface ZoteroSearch {
  libraryID: number;
  addCondition(condition: string, operator?: string, value?: string): void;
  search(): Promise<number[]>;
}

export interface ZoteroCollectionTreeRow {
  ref?: unknown;
  isLibrary?(exact?: boolean): boolean;
  isGroup?(): boolean;
  isCollection?(): boolean;
  isSearch?(): boolean;
  isUnfiled?(): boolean;
  isTrash?(): boolean;
  isFeed?(): boolean;
  isFeeds?(): boolean;
  isDuplicates?(): boolean;
  isPublications?(): boolean;
  isHeader?(): boolean;
  isShare?(): boolean;
}

export interface ZoteroItemTreeRow {
  id: number;
  ref: ZoteroItem;
}

export interface ZoteroItemsView {
  getRow(index: number): ZoteroItemTreeRow | undefined;
  setFilter?(filterID: string, search: ZoteroSearch | null): Promise<void> | void;
  removeFilter?(filterID: string): Promise<void> | void;
  refresh?(): Promise<void> | void;
  refreshAndMaintainSelection?(): Promise<void> | void;
  waitForLoad?(): Promise<void>;
}

export interface ZoteroCollectionsView {
  onSelect?: {
    addListener(fn: () => void): void;
    removeListener(fn: () => void): void;
  };
  selection?: {
    focused?: number;
  };
  _treebox?: HTMLElement;
}

export interface ZoteroPane {
  itemsView?: ZoteroItemsView | null;
  collectionsView?: ZoteroCollectionsView | null;
  getSelectedLibraryID(): number;
  getSelectedCollection(): ZoteroCollection | false | null;
  getSelectedCollections?(): ZoteroCollection[];
  getSelectedSavedSearch?(): ZoteroSearch | false | null;
  getSelectedSearch?(): ZoteroSearch | false | null;
  getSelectedItems(): ZoteroItem[];
  getCollectionTreeRow(): ZoteroCollectionTreeRow | null;
  onCollectionSelected?: () => void;
}

export interface ZoteroColumnOptions {
  dataKey: string;
  label: string;
  pluginID: string;
  enabledTreeIDs?: string[];
  flex?: number;
  width?: string;
  zoteroPersist?: string[];
  dataProvider: (item: ZoteroItem, dataKey: string) => string;
  renderCell?: (
    index: number,
    data: string,
    column: unknown,
    isFirstColumn: boolean,
    doc: Document,
  ) => HTMLElement;
}

export interface ZoteroMenuContext {
  items?: Array<ZoteroItem | number>;
  setVisible?: (visible: boolean) => void;
  setEnabled?: (enabled: boolean) => void;
  setChecked?: (checked: boolean) => void;
  menuElem?: HTMLElement;
}

export interface ZoteroMenuItemConfig {
  menuType: "menuitem" | "submenu" | "separator";
  l10nID?: string;
  label?: string;
  menus?: ZoteroMenuItemConfig[];
  onShowing?: (event: Event, context: ZoteroMenuContext) => void;
  onCommand?: (event: Event, context: ZoteroMenuContext) => void;
}

export interface ZoteroMenuRegistration {
  menuID: string;
  pluginID: string;
  target: string;
  menus: ZoteroMenuItemConfig[];
}

export interface ZoteroReaderInstance {
  itemID?: number;
  tabID?: string;
}

export interface ZoteroReaderToolbarEvent {
  reader?: ZoteroReaderInstance;
  doc: Document;
  append?: (node: Node) => void;
  target?: HTMLElement;
}

export interface ZoteroGlobal {
  debug(msg: string): void;
  logError(err: unknown): void;
  Search: new (options?: { libraryID?: number }) => ZoteroSearch;
  DB: {
    executeTransaction(fn: () => Promise<void>): Promise<void>;
  };
  Items: {
    get(id: number): ZoteroItem | false;
    getAsync(ids: number[]): Promise<ZoteroItem[]>;
    getAll(
      libraryID: number,
      onlyTopLevel?: boolean,
      includeDeleted?: boolean,
    ): Promise<ZoteroItem[]>;
  };
  Prefs: {
    get(pref: string, global?: boolean): unknown;
  };
  Notifier: {
    registerObserver(
      observer: {
        notify: (
          event: string,
          type: string,
          ids: Array<number | string>,
          extraData: Record<string, unknown>,
        ) => void;
      },
      types: string[],
      id?: string,
      priority?: number,
    ): string;
    unregisterObserver(id: string): void;
  };
  ItemTreeManager: {
    registerColumn(options: ZoteroColumnOptions): Promise<string | false>;
    unregisterColumn(dataKey: string): Promise<void>;
  };
  MenuManager?: {
    registerMenu(options: ZoteroMenuRegistration): string | false;
    unregisterMenu(menuID: string): void;
  };
  Reader?: {
    registerEventListener(
      type: "renderToolbar",
      handler: (event: ZoteroReaderToolbarEvent) => void,
      pluginID: string,
    ): void;
    unregisterEventListener?(
      type: "renderToolbar",
      handler: (event: ZoteroReaderToolbarEvent) => void,
    ): void;
  };
  getActiveZoteroPane(): ZoteroPane | null;
  getMainWindows(): ZoteroWindow[];
}

export interface L10nFileSourceConstructor {
  new (
    name: string,
    metasource: string,
    locales: string[],
    prePath: string,
  ): unknown;
}

export interface L10nRegistryGlobal {
  getInstance(): {
    registerSources(sources: unknown[]): void;
    removeSources(names: string[]): void;
  };
}

export interface ZoteroWindow extends Window {
  ZoteroPane?: ZoteroPane;
  MozXULElement?: {
    insertFTLIfNeeded(filename: string): void;
  };
  L10nRegistry?: L10nRegistryGlobal;
  L10nFileSource?: L10nFileSourceConstructor;
}

export interface ChromeRegistrationHandle {
  destruct(): void;
}

export interface BootstrapData {
  id: string;
  version: string;
  rootURI: string;
  resourceURI?: unknown;
}

declare global {
  // eslint-disable-next-line no-var
  var Zotero: ZoteroGlobal;
  // eslint-disable-next-line no-var
  var Services: {
    io: {
      newURI(spec: string): unknown;
    };
  };
  // eslint-disable-next-line no-var
  var Components: {
    classes: Record<string, { getService(iface: unknown): unknown }>;
    interfaces: Record<string, unknown>;
  };
  // eslint-disable-next-line no-var
  var L10nRegistry: L10nRegistryGlobal | undefined;
  // eslint-disable-next-line no-var
  var L10nFileSource: L10nFileSourceConstructor | undefined;
  // eslint-disable-next-line no-var
  var __ZRT_STYLES_CSS__: string | undefined;
}
