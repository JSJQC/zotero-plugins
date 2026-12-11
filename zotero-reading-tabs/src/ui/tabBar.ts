import { computeReadingProgress } from "../statusStore.ts";
import { TAB_BAR_ID, TAB_DEFINITIONS } from "../types.ts";
import type { StatusCounts, TabKey, ZoteroWindow } from "../types.ts";

const XHTML_NS = "http://www.w3.org/1999/xhtml";
const SVG_NS = "http://www.w3.org/2000/svg";

function createTabIcon(doc: Document, key: TabKey): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, "svg") as SVGSVGElement;
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const addPath = (d: string, extra?: Record<string, string>) => {
    const path = doc.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    if (extra) {
      for (const [attr, val] of Object.entries(extra)) {
        path.setAttribute(attr, val);
      }
    }
    svg.appendChild(path);
  };

  const addCircle = (cx: string, cy: string, r: string, extra?: Record<string, string>) => {
    const circle = doc.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", cx);
    circle.setAttribute("cy", cy);
    circle.setAttribute("r", r);
    if (extra) {
      for (const [attr, val] of Object.entries(extra)) {
        circle.setAttribute(attr, val);
      }
    }
    svg.appendChild(circle);
  };

  if (key === "all") {
    // Stacked layers icon
    addPath("M8 2.25 13.75 5.25 8 8.25 2.25 5.25 8 2.25Z");
    addPath("M2.25 8.25 8 11.25 13.75 8.25");
    addPath("M2.25 11.25 8 14.25 13.75 11.25");
  } else if (key === "not-read") {
    // Dashed circle icon
    addCircle("8", "8", "5.5", { "stroke-dasharray": "2.4 2.4" });
  } else if (key === "to-read") {
    // Bookmark icon
    addPath("M4.25 2.75h7.5a.75.75 0 0 1 .75.75v9.75L8 10.5l-4.5 2.75V3.5a.75.75 0 0 1 .75-.75Z");
  } else if (key === "reading") {
    // Open book icon
    addPath("M8 4.25C6.8 3.25 5 2.9 2.5 3.1v8.7c2.5-.2 4.3.2 5.5 1.2");
    addPath("M8 4.25C9.2 3.25 11 2.9 13.5 3.1v8.7c-2.5-.2-4.3.2-5.5 1.2");
    addPath("M8 4.25V13");
  } else if (key === "textbooks") {
    // Closed book / textbook icon
    addPath("M3.75 3.75A1.5 1.5 0 0 1 5.25 2.25h7v11.5h-7a1.5 1.5 0 0 1-1.5-1.5v-8.5Z");
    addPath("M3.75 11.75a1.5 1.5 0 0 1 1.5-1.5h7");
  } else {
    // Check circle icon
    addCircle("8", "8", "5.5");
    addPath("M5.6 8.1 7.2 9.7 10.6 6.3");
  }

  return svg;
}

export class ReadingTabBar {
  private readonly win: ZoteroWindow;
  private readonly onSelectTab: (tab: TabKey) => void;
  private container: HTMLElement | null = null;
  private buttons = new Map<TabKey, HTMLButtonElement>();
  private countBadges = new Map<TabKey, HTMLElement>();
  private progressEl: HTMLElement | null = null;
  private progressReadFill: HTMLElement | null = null;
  private progressReadingFill: HTMLElement | null = null;
  private progressLabel: HTMLElement | null = null;
  private mountTimer: number | null = null;
  private activeTab: TabKey = "all";
  private counts: StatusCounts = {
    all: 0,
    "not-read": 0,
    "to-read": 0,
    reading: 0,
    read: 0,
    textbooks: 0,
  };
  private visible = true;
  private destroyed = false;

  constructor(win: ZoteroWindow, onSelectTab: (tab: TabKey) => void) {
    this.win = win;
    this.onSelectTab = onSelectTab;
  }

  /**
   * Attempts to mount the tab bar immediately above `#zotero-items-tree`.
   * Retries briefly if Zotero's library pane hasn't finished initializing yet.
   */
  public mount(onMounted?: () => void): void {
    if (this.destroyed) {
      return;
    }

    let attempts = 0;
    const maxAttempts = 30;

    const tryMount = () => {
      if (this.destroyed) {
        return;
      }

      const doc = this.win.document;
      // Remove any stale tab bar from an earlier reload
      const existing = doc.getElementById(TAB_BAR_ID);
      if (existing) {
        existing.remove();
      }

      const itemsPane = doc.getElementById("zotero-items-pane");
      const itemsPaneContainer =
        doc.getElementById("zotero-items-pane-container") ?? itemsPane?.parentNode;

      if (itemsPane && itemsPaneContainer) {
        this.buildDom(doc);
        if (this.container) {
          itemsPaneContainer.insertBefore(this.container, itemsPane);
          this.syncActiveState();
          this.syncCounts();
          this.syncVisibility();
        }
        onMounted?.();
        return;
      }

      const itemsTree = doc.getElementById("zotero-items-tree");
      const treeParent = itemsTree?.parentNode;
      if (itemsTree && treeParent) {
        this.buildDom(doc);
        if (this.container) {
          treeParent.insertBefore(this.container, itemsTree);
          this.syncActiveState();
          this.syncCounts();
          this.syncVisibility();
        }
        onMounted?.();
        return;
      }

      attempts += 1;
      if (attempts < maxAttempts) {
        this.mountTimer = this.win.setTimeout(tryMount, 150);
      } else {
        Zotero.debug("ReadingTabs: Could not find #zotero-items-tree mount target.");
      }
    };

    tryMount();
  }

  private buildDom(doc: Document): void {
    const bar = doc.createElementNS(XHTML_NS, "div") as HTMLElement;
    bar.id = TAB_BAR_ID;
    bar.setAttribute("role", "tablist");
    bar.setAttribute("aria-label", "Reading status filter");

    this.buttons.clear();
    this.countBadges.clear();
    this.progressEl = null;
    this.progressReadFill = null;
    this.progressReadingFill = null;
    this.progressLabel = null;

    for (const def of TAB_DEFINITIONS) {
      const btn = doc.createElementNS(XHTML_NS, "button") as HTMLButtonElement;
      btn.type = "button";
      btn.className = "zrt-tab";
      btn.dataset.tab = def.key;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", def.key === this.activeTab ? "true" : "false");
      btn.tabIndex = def.key === this.activeTab ? 0 : -1;

      const iconWrap = doc.createElementNS(XHTML_NS, "span") as HTMLElement;
      iconWrap.className = "zrt-tab-icon";
      iconWrap.appendChild(createTabIcon(doc, def.key));

      const labelEl = doc.createElementNS(XHTML_NS, "span") as HTMLElement;
      labelEl.className = "zrt-tab-label";
      labelEl.setAttribute("data-l10n-id", def.l10nId);
      labelEl.textContent = def.label;

      const countEl = doc.createElementNS(XHTML_NS, "span") as HTMLElement;
      countEl.className = "zrt-tab-count";
      countEl.textContent = "0";

      btn.appendChild(iconWrap);
      btn.appendChild(labelEl);
      btn.appendChild(countEl);

      btn.addEventListener("click", (event) => {
        event.preventDefault();
        this.onSelectTab(def.key);
      });

      btn.addEventListener("keydown", (event) => {
        this.handleKeyDown(event as KeyboardEvent, def.key);
      });

      bar.appendChild(btn);
      this.buttons.set(def.key, btn);
      this.countBadges.set(def.key, countEl);
    }

    // Subtle right-aligned two-segment collection reading progress indicator
    const progressEl = doc.createElementNS(XHTML_NS, "div") as HTMLElement;
    progressEl.className = "zrt-progress";
    progressEl.hidden = true;

    const track = doc.createElementNS(XHTML_NS, "div") as HTMLElement;
    track.className = "zrt-progress-track";
    track.setAttribute("aria-hidden", "true");

    const readFill = doc.createElementNS(XHTML_NS, "span") as HTMLElement;
    readFill.className = "zrt-progress-fill-read";

    const readingFill = doc.createElementNS(XHTML_NS, "span") as HTMLElement;
    readingFill.className = "zrt-progress-fill-reading";

    track.appendChild(readFill);
    track.appendChild(readingFill);

    const progressLabel = doc.createElementNS(XHTML_NS, "span") as HTMLElement;
    progressLabel.className = "zrt-progress-label";
    progressLabel.textContent = "0% read";

    progressEl.appendChild(track);
    progressEl.appendChild(progressLabel);
    bar.appendChild(progressEl);

    this.progressEl = progressEl;
    this.progressReadFill = readFill;
    this.progressReadingFill = readingFill;
    this.progressLabel = progressLabel;

    this.container = bar;
  }

  private handleKeyDown(event: KeyboardEvent, currentKey: TabKey): void {
    const keys = TAB_DEFINITIONS.map((d) => d.key);
    const idx = keys.indexOf(currentKey);
    if (idx === -1) {
      return;
    }

    let nextIdx = -1;
    if (event.key === "ArrowRight") {
      nextIdx = (idx + 1) % keys.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx = (idx - 1 + keys.length) % keys.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = keys.length - 1;
    }

    if (nextIdx !== -1) {
      event.preventDefault();
      const nextKey = keys[nextIdx]!;
      this.onSelectTab(nextKey);
      this.buttons.get(nextKey)?.focus();
    }
  }

  public isMounted(): boolean {
    return Boolean(this.container && this.container.isConnected);
  }

  public setActiveTab(tab: TabKey): void {
    this.activeTab = tab;
    this.syncActiveState();
  }

  public updateCounts(counts: StatusCounts): void {
    this.counts = counts;
    this.syncCounts();
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    this.syncVisibility();
  }

  private syncActiveState(): void {
    for (const [key, btn] of this.buttons) {
      const selected = key === this.activeTab;
      btn.setAttribute("aria-selected", selected ? "true" : "false");
      btn.tabIndex = selected ? 0 : -1;
    }
  }

  private syncCounts(): void {
    for (const [key, badge] of this.countBadges) {
      badge.textContent = String(this.counts[key]);
    }

    if (!this.progressEl || !this.progressReadFill || !this.progressReadingFill || !this.progressLabel) {
      return;
    }

    const progress = computeReadingProgress(this.counts);
    if (progress.total === 0) {
      this.progressEl.hidden = true;
      return;
    }

    this.progressEl.hidden = false;
    this.progressEl.title = progress.tooltip;
    this.progressEl.setAttribute("aria-label", `${progress.displayPercent}% read (${progress.tooltip})`);
    this.progressReadFill.style.width = `${progress.readPercent.toFixed(2)}%`;
    this.progressReadingFill.style.width = `${progress.readingPercent.toFixed(2)}%`;
    this.progressLabel.textContent = `${progress.displayPercent}% read`;
  }

  private syncVisibility(): void {
    if (!this.container) {
      return;
    }
    this.container.hidden = !this.visible;
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.mountTimer !== null) {
      this.win.clearTimeout(this.mountTimer);
      this.mountTimer = null;
    }
    if (this.container) {
      this.container.remove();
      this.container = null;
    }
    this.buttons.clear();
    this.countBadges.clear();
    this.progressEl = null;
    this.progressReadFill = null;
    this.progressReadingFill = null;
    this.progressLabel = null;
  }
}
