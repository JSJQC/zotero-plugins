import {
  cycleReadingStatus,
  getStatusSortKey,
  parseSortKeyToStatus,
} from "../statusStore.ts";
import { COLUMN_DATA_KEY, PLUGIN_ID, STATUS_LABELS } from "../types.ts";
import type { ZoteroItem, ZoteroWindow } from "../types.ts";
import { getItemReadingStatus, setItemsReadingStatus } from "../zoteroData.ts";

const XHTML_NS = "http://www.w3.org/1999/xhtml";

export class StatusColumnController {
  private registeredKey: string | null = null;
  private readonly onStatusChanged: () => void;

  constructor(onStatusChanged: () => void) {
    this.onStatusChanged = onStatusChanged;
  }

  public async register(): Promise<void> {
    if (this.registeredKey) {
      return;
    }

    const key = await Zotero.ItemTreeManager.registerColumn({
      dataKey: COLUMN_DATA_KEY,
      label: "Status",
      pluginID: PLUGIN_ID,
      enabledTreeIDs: ["main"],
      width: "108px",
      zoteroPersist: ["width", "hidden", "sortDirection"],
      dataProvider: (item: ZoteroItem) => {
        if (!item || !item.isRegularItem()) {
          return "";
        }
        return getStatusSortKey(getItemReadingStatus(item));
      },
      renderCell: (index, data, _column, _isFirstColumn, doc) => {
        const cell = doc.createElementNS(XHTML_NS, "span") as HTMLElement;
        cell.className = "zrt-status-cell";

        const status = parseSortKeyToStatus(data);
        if (!status) {
          return cell;
        }

        const pill = doc.createElementNS(XHTML_NS, "span") as HTMLElement;
        pill.className = "zrt-status-pill";
        pill.dataset.status = status;
        pill.setAttribute("role", "button");
        pill.setAttribute("title", `${STATUS_LABELS[status]} — click to cycle status`);

        const dot = doc.createElementNS(XHTML_NS, "span") as HTMLElement;
        dot.className = "zrt-status-dot";

        const text = doc.createElementNS(XHTML_NS, "span") as HTMLElement;
        text.className = "zrt-status-label";
        text.textContent = STATUS_LABELS[status];

        pill.appendChild(dot);
        pill.appendChild(text);

        // Prevent row selection jump or accidental PDF open when clicking the status pill
        pill.addEventListener("mousedown", (event) => {
          event.stopPropagation();
        });

        pill.addEventListener("dblclick", (event) => {
          event.preventDefault();
          event.stopPropagation();
        });

        pill.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          void this.handleCellClick(doc, index);
        });

        cell.appendChild(pill);
        return cell;
      },
    });

    if (typeof key === "string" && key.length > 0) {
      this.registeredKey = key;
    }
  }

  private async handleCellClick(doc: Document, rowIndex: number): Promise<void> {
    try {
      const win = doc.defaultView as ZoteroWindow | null;
      const pane = win?.ZoteroPane ?? Zotero.getActiveZoteroPane();
      const row = pane?.itemsView?.getRow(rowIndex);
      if (!row) {
        return;
      }

      const item = row.ref ?? (row.id ? Zotero.Items.get(row.id) : false);
      if (!item || !item.isRegularItem()) {
        return;
      }

      const currentStatus = getItemReadingStatus(item);
      const nextStatus = cycleReadingStatus(currentStatus);
      await setItemsReadingStatus([item], nextStatus);
      this.onStatusChanged();
    } catch (err) {
      Zotero.logError(err);
    }
  }

  public async unregister(): Promise<void> {
    if (!this.registeredKey) {
      return;
    }
    try {
      await Zotero.ItemTreeManager.unregisterColumn(this.registeredKey);
    } catch (err) {
      Zotero.logError(err);
    } finally {
      this.registeredKey = null;
    }
  }
}
