import { cycleReadingStatus } from "../statusStore.ts";
import { PLUGIN_ID, STATUS_LABELS } from "../types.ts";
import type {
  ReadingStatus,
  ZoteroItem,
  ZoteroReaderToolbarEvent,
} from "../types.ts";
import { getItemReadingStatus, setItemsReadingStatus } from "../zoteroData.ts";

const READER_STYLE_ID = "zrt-reader-style";
const READER_PILL_ID = "zrt-reader-pill";

const READER_PILL_CSS = `
.zrt-reader-pill {
  appearance: none;
  -moz-appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 9px 0 7px;
  margin: 0 6px;
  border-radius: 999px;
  border: 1px solid transparent;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition: transform 100ms ease, filter 120ms ease, background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}
.zrt-reader-pill:hover {
  filter: brightness(0.95);
}
.zrt-reader-pill:active {
  transform: scale(0.96);
}
.zrt-reader-pill-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
.zrt-reader-pill[data-status="not-read"] {
  color: #334155;
  background: rgba(100, 116, 139, 0.14);
  border-color: rgba(100, 116, 139, 0.30);
}
.zrt-reader-pill[data-status="not-read"] .zrt-reader-pill-dot {
  background: #64748b;
}
.zrt-reader-pill[data-status="to-read"] {
  color: #1d4ed8;
  background: rgba(59, 130, 246, 0.15);
  border-color: rgba(59, 130, 246, 0.36);
}
.zrt-reader-pill[data-status="to-read"] .zrt-reader-pill-dot {
  background: #3b82f6;
}
.zrt-reader-pill[data-status="reading"] {
  color: #b45309;
  background: rgba(245, 158, 11, 0.16);
  border-color: rgba(245, 158, 11, 0.36);
}
.zrt-reader-pill[data-status="reading"] .zrt-reader-pill-dot {
  background: #f59e0b;
}
.zrt-reader-pill[data-status="read"] {
  color: #047857;
  background: rgba(16, 185, 129, 0.16);
  border-color: rgba(16, 185, 129, 0.36);
}
.zrt-reader-pill[data-status="read"] .zrt-reader-pill-dot {
  background: #10b981;
}
.zrt-reader-pill[data-status="textbooks"] {
  color: #6d28d9;
  background: rgba(139, 92, 246, 0.15);
  border-color: rgba(139, 92, 246, 0.36);
}
.zrt-reader-pill[data-status="textbooks"] .zrt-reader-pill-dot {
  background: #8b5cf6;
}
@media (prefers-color-scheme: dark) {
  .zrt-reader-pill[data-status="not-read"] {
    color: #cbd5e1;
    background: rgba(148, 163, 184, 0.20);
    border-color: rgba(148, 163, 184, 0.36);
  }
  .zrt-reader-pill[data-status="not-read"] .zrt-reader-pill-dot {
    background: #94a3b8;
  }
  .zrt-reader-pill[data-status="to-read"] {
    color: #60a5fa;
    background: rgba(59, 130, 246, 0.20);
    border-color: rgba(59, 130, 246, 0.40);
  }
  .zrt-reader-pill[data-status="to-read"] .zrt-reader-pill-dot {
    background: #60a5fa;
  }
  .zrt-reader-pill[data-status="reading"] {
    color: #fbbf24;
    background: rgba(245, 158, 11, 0.20);
    border-color: rgba(245, 158, 11, 0.40);
  }
  .zrt-reader-pill[data-status="reading"] .zrt-reader-pill-dot {
    background: #fbbf24;
  }
  .zrt-reader-pill[data-status="read"] {
    color: #34d399;
    background: rgba(16, 185, 129, 0.20);
    border-color: rgba(16, 185, 129, 0.40);
  }
  .zrt-reader-pill[data-status="read"] .zrt-reader-pill-dot {
    background: #34d399;
  }
  .zrt-reader-pill[data-status="textbooks"] {
    color: #a78bfa;
    background: rgba(139, 92, 246, 0.20);
    border-color: rgba(139, 92, 246, 0.40);
  }
  .zrt-reader-pill[data-status="textbooks"] .zrt-reader-pill-dot {
    background: #a78bfa;
  }
}
:root[data-color-scheme="dark"] .zrt-reader-pill[data-status="not-read"],
.dark .zrt-reader-pill[data-status="not-read"] {
  color: #cbd5e1;
  background: rgba(148, 163, 184, 0.20);
  border-color: rgba(148, 163, 184, 0.36);
}
:root[data-color-scheme="dark"] .zrt-reader-pill[data-status="not-read"] .zrt-reader-pill-dot,
.dark .zrt-reader-pill[data-status="not-read"] .zrt-reader-pill-dot {
  background: #94a3b8;
}
:root[data-color-scheme="dark"] .zrt-reader-pill[data-status="to-read"],
.dark .zrt-reader-pill[data-status="to-read"] {
  color: #60a5fa;
  background: rgba(59, 130, 246, 0.20);
  border-color: rgba(59, 130, 246, 0.40);
}
:root[data-color-scheme="dark"] .zrt-reader-pill[data-status="to-read"] .zrt-reader-pill-dot,
.dark .zrt-reader-pill[data-status="to-read"] .zrt-reader-pill-dot {
  background: #60a5fa;
}
:root[data-color-scheme="dark"] .zrt-reader-pill[data-status="reading"],
.dark .zrt-reader-pill[data-status="reading"] {
  color: #fbbf24;
  background: rgba(245, 158, 11, 0.20);
  border-color: rgba(245, 158, 11, 0.40);
}
:root[data-color-scheme="dark"] .zrt-reader-pill[data-status="reading"] .zrt-reader-pill-dot,
.dark .zrt-reader-pill[data-status="reading"] .zrt-reader-pill-dot {
  background: #fbbf24;
}
:root[data-color-scheme="dark"] .zrt-reader-pill[data-status="read"],
.dark .zrt-reader-pill[data-status="read"] {
  color: #34d399;
  background: rgba(16, 185, 129, 0.20);
  border-color: rgba(16, 185, 129, 0.40);
}
:root[data-color-scheme="dark"] .zrt-reader-pill[data-status="read"] .zrt-reader-pill-dot,
.dark .zrt-reader-pill[data-status="read"] .zrt-reader-pill-dot {
  background: #34d399;
}
:root[data-color-scheme="dark"] .zrt-reader-pill[data-status="textbooks"],
.dark .zrt-reader-pill[data-status="textbooks"] {
  color: #a78bfa;
  background: rgba(139, 92, 246, 0.20);
  border-color: rgba(139, 92, 246, 0.40);
}
:root[data-color-scheme="dark"] .zrt-reader-pill[data-status="textbooks"] .zrt-reader-pill-dot,
.dark .zrt-reader-pill[data-status="textbooks"] .zrt-reader-pill-dot {
  background: #a78bfa;
}
`;

interface TrackedPill {
  btn: HTMLButtonElement;
  labelEl: HTMLSpanElement;
  doc: Document;
}

function resolveParentRegularItem(itemID: number | undefined): ZoteroItem | null {
  if (!itemID) {
    return null;
  }

  const item = Zotero.Items.get(itemID);
  if (!item) {
    return null;
  }

  if (item.isRegularItem()) {
    return item;
  }

  const parent =
    item.parentItem ||
    (typeof item.parentID === "number" ? Zotero.Items.get(item.parentID) : false);

  if (parent && parent.isRegularItem()) {
    return parent;
  }

  return null;
}

function applyPillState(
  btn: HTMLButtonElement,
  labelEl: HTMLSpanElement,
  status: ReadingStatus,
): void {
  btn.dataset.status = status;
  labelEl.textContent = STATUS_LABELS[status];
  btn.title = `Reading status: ${STATUS_LABELS[status]} — click to cycle`;
  btn.setAttribute("aria-label", `Reading status: ${STATUS_LABELS[status]}. Click to change.`);
}

export class ReaderToolbarController {
  private readonly onStatusChanged: () => void;
  private registered = false;
  private trackedByItemId = new Map<number, Set<TrackedPill>>();
  private injectedDocs = new Set<Document>();

  private readonly handleRenderToolbar = (event: ZoteroReaderToolbarEvent): void => {
    try {
      const doc = event.doc;
      if (!doc) {
        return;
      }

      const parentItem = resolveParentRegularItem(event.reader?.itemID);
      if (!parentItem) {
        return;
      }

      this.ensureReaderStyles(doc);

      const parentItemId = parentItem.id;
      const existing = doc.getElementById(READER_PILL_ID) as HTMLButtonElement | null;
      if (existing && existing.isConnected && existing.dataset.itemId === String(parentItemId)) {
        const existingLabel = existing.querySelector(".zrt-reader-pill-label") as HTMLSpanElement | null;
        if (existingLabel) {
          applyPillState(existing, existingLabel, getItemReadingStatus(parentItem));
          this.trackPill(parentItemId, { btn: existing, labelEl: existingLabel, doc });
          return;
        }
      }
      existing?.remove();

      const btn = doc.createElement("button") as HTMLButtonElement;
      btn.id = READER_PILL_ID;
      btn.type = "button";
      btn.className = "zrt-reader-pill";
      btn.dataset.itemId = String(parentItemId);

      const dot = doc.createElement("span") as HTMLSpanElement;
      dot.className = "zrt-reader-pill-dot";

      const labelEl = doc.createElement("span") as HTMLSpanElement;
      labelEl.className = "zrt-reader-pill-label";

      btn.appendChild(dot);
      btn.appendChild(labelEl);

      applyPillState(btn, labelEl, getItemReadingStatus(parentItem));

      // Keep focus in the reader canvas so the first single-click isn't swallowed by a focus/toolbar refresh
      btn.addEventListener("mousedown", (mouseEvent) => {
        mouseEvent.preventDefault();
        mouseEvent.stopPropagation();
      });

      btn.addEventListener("dblclick", (dblEvent) => {
        dblEvent.preventDefault();
        dblEvent.stopPropagation();
      });

      btn.addEventListener("click", (clickEvent) => {
        clickEvent.preventDefault();
        clickEvent.stopPropagation();
        void this.handlePillClick(parentItemId);
      });

      if (typeof event.append === "function") {
        event.append(btn);
      } else {
        const container =
          event.target ?? doc.querySelector(".custom-sections") ?? doc.querySelector("#toolbarViewerRight");
        container?.appendChild(btn);
      }

      this.trackPill(parentItemId, { btn, labelEl, doc });
    } catch (err) {
      Zotero.logError(err);
    }
  };

  constructor(onStatusChanged: () => void) {
    this.onStatusChanged = onStatusChanged;
  }

  public register(): void {
    if (this.registered || !Zotero.Reader?.registerEventListener) {
      return;
    }

    try {
      Zotero.Reader.registerEventListener("renderToolbar", this.handleRenderToolbar, PLUGIN_ID);
      this.registered = true;
    } catch (err) {
      Zotero.logError(err);
    }
  }

  /**
   * Keeps any open PDF Reader toolbar pills live-synced when item statuses
   * are modified from the Library view (or another open reader tab).
   */
  public syncItems(ids?: Array<number | string>): void {
    const targetIds: number[] = [];

    if (ids && ids.length > 0) {
      for (const rawId of ids) {
        const num = typeof rawId === "number" ? rawId : Number(rawId);
        if (Number.isFinite(num) && this.trackedByItemId.has(num)) {
          targetIds.push(num);
        }
      }
    } else {
      for (const id of this.trackedByItemId.keys()) {
        targetIds.push(id);
      }
    }

    for (const itemId of targetIds) {
      const set = this.trackedByItemId.get(itemId);
      if (!set) {
        continue;
      }

      const item = Zotero.Items.get(itemId);
      const status = item && item.isRegularItem() ? getItemReadingStatus(item) : null;

      for (const entry of Array.from(set)) {
        if (!entry.btn.isConnected) {
          set.delete(entry);
          continue;
        }
        if (status) {
          applyPillState(entry.btn, entry.labelEl, status);
        }
      }

      if (set.size === 0) {
        this.trackedByItemId.delete(itemId);
      }
    }
  }

  public unregister(): void {
    if (this.registered && Zotero.Reader?.unregisterEventListener) {
      try {
        Zotero.Reader.unregisterEventListener("renderToolbar", this.handleRenderToolbar);
      } catch (err) {
        Zotero.logError(err);
      }
    }
    this.registered = false;

    for (const set of this.trackedByItemId.values()) {
      for (const entry of set) {
        try {
          entry.btn.remove();
        } catch {
          // Ignore closed reader document errors
        }
      }
    }
    this.trackedByItemId.clear();

    for (const doc of this.injectedDocs) {
      try {
        doc.getElementById(READER_STYLE_ID)?.remove();
      } catch {
        // Ignore closed reader document errors
      }
    }
    this.injectedDocs.clear();
  }

  private async handlePillClick(parentItemId: number): Promise<void> {
    try {
      const item = Zotero.Items.get(parentItemId);
      if (!item || !item.isRegularItem()) {
        return;
      }

      const nextStatus = cycleReadingStatus(getItemReadingStatus(item));
      await setItemsReadingStatus([item], nextStatus);
      this.syncItems([parentItemId]);
      this.onStatusChanged();
    } catch (err) {
      Zotero.logError(err);
    }
  }

  private trackPill(itemId: number, entry: TrackedPill): void {
    let set = this.trackedByItemId.get(itemId);
    if (!set) {
      set = new Set<TrackedPill>();
      this.trackedByItemId.set(itemId, set);
    }
    for (const existing of Array.from(set)) {
      if (!existing.btn.isConnected) {
        set.delete(existing);
      }
    }
    set.add(entry);
  }

  private ensureReaderStyles(doc: Document): void {
    if (doc.getElementById(READER_STYLE_ID)) {
      return;
    }
    const style = doc.createElement("style");
    style.id = READER_STYLE_ID;
    style.textContent = READER_PILL_CSS;
    (doc.head ?? doc.documentElement)?.appendChild(style);
    this.injectedDocs.add(doc);
  }
}
