import { PLUGIN_ID, STATUS_LABELS } from "../types.ts";
import type {
  ReadingStatus,
  ZoteroItem,
  ZoteroMenuContext,
  ZoteroWindow,
} from "../types.ts";
import { getItemReadingStatus, setItemsReadingStatus } from "../zoteroData.ts";

const MENU_ID = "zrt-item-context-menu";
const FALLBACK_SEP_ID = "zrt-fallback-menu-sep";
const FALLBACK_MENU_ID = "zrt-fallback-menu-parent";

const STATUS_MENU_ENTRIES: ReadonlyArray<{
  status: ReadingStatus;
  l10nID: string;
  label: string;
}> = [
  { status: "not-read", l10nID: "zrt-menu-not-read", label: STATUS_LABELS["not-read"] },
  { status: "to-read", l10nID: "zrt-menu-to-read", label: STATUS_LABELS["to-read"] },
  { status: "reading", l10nID: "zrt-menu-reading", label: STATUS_LABELS.reading },
  { status: "read", l10nID: "zrt-menu-read", label: STATUS_LABELS.read },
  { status: "textbooks", l10nID: "zrt-menu-textbooks", label: STATUS_LABELS.textbooks },
];

function getRegularItemsFromContext(context?: ZoteroMenuContext): ZoteroItem[] {
  const raw =
    context?.items && context.items.length > 0
      ? context.items
      : (Zotero.getActiveZoteroPane()?.getSelectedItems() ?? []);
  const resolved: ZoteroItem[] = [];
  for (const entry of raw) {
    const item = typeof entry === "number" ? Zotero.Items.get(entry) : entry;
    if (item && typeof item.isRegularItem === "function" && item.isRegularItem()) {
      resolved.push(item);
    }
  }
  return resolved;
}

function allItemsHaveStatus(items: ZoteroItem[], status: ReadingStatus): boolean {
  if (items.length === 0) {
    return false;
  }
  return items.every((item) => getItemReadingStatus(item) === status);
}

export class ContextMenuController {
  private readonly onStatusChanged: () => void;
  private registeredMenuID: string | null = null;
  private fallbackCleanups = new Map<ZoteroWindow, () => void>();

  constructor(onStatusChanged: () => void) {
    this.onStatusChanged = onStatusChanged;
  }

  public registerGlobal(): void {
    if (this.registeredMenuID || !Zotero.MenuManager?.registerMenu) {
      return;
    }

    // Clear any leftover registration from a hot-reinstall before registering
    try {
      Zotero.MenuManager.unregisterMenu?.(MENU_ID);
    } catch {
      // Ignore if not previously registered
    }

    try {
      const result = Zotero.MenuManager.registerMenu({
        menuID: MENU_ID,
        pluginID: PLUGIN_ID,
        target: "main/library/item",
        menus: [
          {
            menuType: "submenu",
            l10nID: "zrt-menu-parent",
            onShowing: (_event, context) => {
              const hasRegular = getRegularItemsFromContext(context).length > 0;
              context.setVisible?.(hasRegular);
              if (context.menuElem && !context.menuElem.getAttribute("label")) {
                context.menuElem.setAttribute("label", "Reading Status");
              }
            },
            menus: STATUS_MENU_ENTRIES.map((entry) => ({
              menuType: "menuitem" as const,
              l10nID: entry.l10nID,
              onShowing: (_event, context) => {
                const items = getRegularItemsFromContext(context);
                const checked = allItemsHaveStatus(items, entry.status);
                context.setChecked?.(checked);
                if (context.menuElem) {
                  context.menuElem.removeAttribute("data-l10n-id");
                  context.menuElem.setAttribute(
                    "label",
                    checked ? `✓ ${entry.label}` : entry.label,
                  );
                }
              },
              onCommand: (_event, context) => {
                const items = getRegularItemsFromContext(context);
                void this.applyStatus(items, entry.status);
              },
            })),
          },
        ],
      });

      if (typeof result === "string" && result.length > 0) {
        this.registeredMenuID = result;
      } else if (result !== false) {
        this.registeredMenuID = MENU_ID;
      }
    } catch (err) {
      Zotero.logError(err);
    }
  }

  /**
   * Fallback for early Zotero 7.0 builds (or if `Zotero.MenuManager.registerMenu` failed).
   * Always cleans up any stale fallback DOM nodes left over from earlier versions.
   */
  public attachWindowFallback(win: ZoteroWindow): void {
    const doc = win.document;
    doc.getElementById(FALLBACK_SEP_ID)?.remove();
    doc.getElementById(FALLBACK_MENU_ID)?.remove();

    if (this.registeredMenuID || this.fallbackCleanups.has(win)) {
      return;
    }

    const itemMenu = doc.getElementById("zotero-itemmenu");
    if (!itemMenu) {
      return;
    }

    const createXul = (tag: string) =>
      doc.createElementNS(
        "http://www.mozilla.org/keymaster/gatekeeper/there.is.only.xul",
        tag,
      );

    const sep = createXul("menuseparator");
    sep.id = FALLBACK_SEP_ID;

    const menu = createXul("menu");
    menu.id = FALLBACK_MENU_ID;
    menu.setAttribute("label", "Reading Status");

    const popup = createXul("menupopup");
    const optionEls: Array<{ status: ReadingStatus; el: Element }> = [];

    for (const entry of STATUS_MENU_ENTRIES) {
      const mi = createXul("menuitem");
      mi.setAttribute("label", entry.label);
      mi.setAttribute("type", "radio");
      mi.addEventListener("command", () => {
        const items = getRegularItemsFromContext();
        void this.applyStatus(items, entry.status);
      });
      popup.appendChild(mi);
      optionEls.push({ status: entry.status, el: mi });
    }

    menu.appendChild(popup);
    itemMenu.appendChild(sep);
    itemMenu.appendChild(menu);

    const onPopupShowing = () => {
      const items = getRegularItemsFromContext();
      const hidden = items.length === 0;
      (sep as HTMLElement).hidden = hidden;
      (menu as HTMLElement).hidden = hidden;
      for (const { status, el } of optionEls) {
        if (allItemsHaveStatus(items, status)) {
          el.setAttribute("checked", "true");
        } else {
          el.removeAttribute("checked");
        }
      }
    };

    itemMenu.addEventListener("popupshowing", onPopupShowing);

    this.fallbackCleanups.set(win, () => {
      itemMenu.removeEventListener("popupshowing", onPopupShowing);
      sep.remove();
      menu.remove();
    });
  }

  public detachWindowFallback(win: ZoteroWindow): void {
    const cleanup = this.fallbackCleanups.get(win);
    if (cleanup) {
      cleanup();
      this.fallbackCleanups.delete(win);
    }
  }

  private async applyStatus(items: ZoteroItem[], status: ReadingStatus): Promise<void> {
    try {
      const changed = await setItemsReadingStatus(items, status);
      if (changed > 0) {
        this.onStatusChanged();
      }
    } catch (err) {
      Zotero.logError(err);
    }
  }

  public unregisterGlobal(): void {
    if (Zotero.MenuManager?.unregisterMenu) {
      const ids = new Set<string>([MENU_ID]);
      if (this.registeredMenuID) {
        ids.add(this.registeredMenuID);
      }
      for (const id of ids) {
        try {
          Zotero.MenuManager.unregisterMenu(id);
        } catch {
          // Ignore if already unregistered
        }
      }
      this.registeredMenuID = null;
    }

    for (const cleanup of this.fallbackCleanups.values()) {
      cleanup();
    }
    this.fallbackCleanups.clear();
  }
}
