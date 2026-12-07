import { computeStatusCounts } from "./statusStore.ts";
import type { StatusCounts, TabKey, ZoteroItemsView, ZoteroWindow } from "./types.ts";
import { ReadingTabBar } from "./ui/tabBar.ts";
import { buildStatusSearch, getScopedRegularItems } from "./zoteroData.ts";

const EMPTY_COUNTS: StatusCounts = {
  all: 0,
  "not-read": 0,
  reading: 0,
  read: 0,
};

/**
 * Zotero 10's `ItemTree.rowProvider.setFilter` accepts:
 * `"search"`, `"citation-search"`, `"advanced-search"`, and `"tags"`.
 * `"advanced-search"` accepts a `Zotero.Search` (cloned per library) or `null` to clear.
 */
const ZOTERO_FILTER_TYPE = "advanced-search";

export class WindowReadingTabsController {
  private readonly win: ZoteroWindow;
  private readonly tabBar: ReadingTabBar;
  private activeTab: TabKey = "all";
  private destroyed = false;
  private refreshTimer: number | null = null;
  private initRetryTimer: number | null = null;
  private pendingReapply = false;
  private lastItemsView: ZoteroItemsView | null = null;
  private cleanupListeners: Array<() => void> = [];

  constructor(win: ZoteroWindow) {
    this.win = win;
    this.tabBar = new ReadingTabBar(win, (tab) => {
      void this.selectTab(tab);
    });
  }

  public init(): void {
    this.tabBar.mount(() => {
      if (this.destroyed) {
        return;
      }
      this.attachCollectionListeners();
      this.scheduleRefresh(true, 100);
    });
  }

  public async selectTab(tab: TabKey): Promise<void> {
    if (this.destroyed) {
      return;
    }
    this.activeTab = tab;
    this.tabBar.setActiveTab(tab);
    await this.applyActiveFilter();
  }

  public scheduleRefresh(reapplyFilter: boolean, delayMs = 80): void {
    if (this.destroyed) {
      return;
    }
    if (reapplyFilter) {
      this.pendingReapply = true;
    }
    if (this.refreshTimer !== null) {
      this.win.clearTimeout(this.refreshTimer);
    }
    this.refreshTimer = this.win.setTimeout(() => {
      this.refreshTimer = null;
      const shouldReapply = this.pendingReapply;
      this.pendingReapply = false;
      void this.refresh(shouldReapply);
    }, delayMs);
  }

  public async refresh(reapplyFilter = false): Promise<void> {
    if (this.destroyed) {
      return;
    }

    if (!this.tabBar.isMounted()) {
      this.tabBar.mount();
    }

    const pane = this.win.ZoteroPane ?? Zotero.getActiveZoteroPane();
    if (!pane) {
      return;
    }

    try {
      const items = await getScopedRegularItems(pane);
      if (this.destroyed) {
        return;
      }

      if (items === null) {
        // Non-paper views (Trash, Feeds, Duplicates): hide bar and clear filter
        this.tabBar.setVisible(false);
        this.tabBar.updateCounts(EMPTY_COUNTS);
        await this.clearFilter(pane.itemsView);
        return;
      }

      this.tabBar.setVisible(true);
      this.tabBar.setActiveTab(this.activeTab);

      const counts = computeStatusCounts(
        items.map((item) => ({
          isRegularItem: item.isRegularItem(),
          extra: item.getField("extra"),
        })),
      );
      this.tabBar.updateCounts(counts);

      const viewChanged = Boolean(pane.itemsView && pane.itemsView !== this.lastItemsView);
      this.lastItemsView = pane.itemsView ?? null;

      if (reapplyFilter || viewChanged || this.activeTab !== "all") {
        await this.applyActiveFilter();
      }
    } catch (err) {
      Zotero.logError(err);
    }
  }

  public destroy(): void {
    this.destroyed = true;

    if (this.refreshTimer !== null) {
      this.win.clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
    if (this.initRetryTimer !== null) {
      this.win.clearTimeout(this.initRetryTimer);
      this.initRetryTimer = null;
    }

    for (const cleanup of this.cleanupListeners) {
      try {
        cleanup();
      } catch (err) {
        Zotero.logError(err);
      }
    }
    this.cleanupListeners = [];

    const pane = this.win.ZoteroPane ?? Zotero.getActiveZoteroPane();
    if (pane?.itemsView) {
      void this.clearFilter(pane.itemsView);
    }

    this.tabBar.destroy();
  }

  private attachCollectionListeners(attempt = 0): void {
    if (this.destroyed) {
      return;
    }

    const pane = this.win.ZoteroPane ?? Zotero.getActiveZoteroPane();
    const collectionsTree = this.win.document.getElementById("zotero-collections-tree");

    if (!pane || (!pane.collectionsView && !collectionsTree)) {
      if (attempt < 30) {
        this.initRetryTimer = this.win.setTimeout(() => {
          this.initRetryTimer = null;
          this.attachCollectionListeners(attempt + 1);
        }, 150);
      }
      return;
    }

    const onCollectionChange = () => {
      // Wait briefly so Zotero finishes switching the underlying itemsView first
      this.scheduleRefresh(true, 90);
    };

    const collectionsView = pane.collectionsView;
    if (collectionsView?.onSelect?.addListener) {
      collectionsView.onSelect.addListener(onCollectionChange);
      this.cleanupListeners.push(() => {
        collectionsView.onSelect?.removeListener(onCollectionChange);
      });
    }

    if (collectionsTree) {
      collectionsTree.addEventListener("select", onCollectionChange);
      collectionsTree.addEventListener("click", onCollectionChange);
      collectionsTree.addEventListener("keyup", onCollectionChange);
      this.cleanupListeners.push(() => {
        collectionsTree.removeEventListener("select", onCollectionChange);
        collectionsTree.removeEventListener("click", onCollectionChange);
        collectionsTree.removeEventListener("keyup", onCollectionChange);
      });
    }
  }

  private async applyActiveFilter(): Promise<void> {
    const pane = this.win.ZoteroPane ?? Zotero.getActiveZoteroPane();
    const itemsView = pane?.itemsView;
    if (!pane || !itemsView) {
      return;
    }

    try {
      if (itemsView.waitForLoad) {
        await itemsView.waitForLoad();
      }
      if (this.destroyed) {
        return;
      }

      if (this.activeTab === "all") {
        await this.clearFilter(itemsView);
        return;
      }

      const libraryID = pane.getSelectedLibraryID();
      const search = buildStatusSearch(this.activeTab, libraryID);

      if (typeof itemsView.setFilter === "function") {
        await itemsView.setFilter(ZOTERO_FILTER_TYPE, search);
      } else {
        Zotero.debug("[ReadingTabs] itemsView.setFilter is unavailable on this Zotero view");
      }
    } catch (err) {
      Zotero.logError(err);
    }
  }

  private async clearFilter(itemsView: ZoteroItemsView | null | undefined): Promise<void> {
    if (!itemsView) {
      return;
    }
    try {
      if (typeof itemsView.setFilter === "function") {
        await itemsView.setFilter(ZOTERO_FILTER_TYPE, null);
      }
    } catch (err) {
      Zotero.logError(err);
    }
  }
}
