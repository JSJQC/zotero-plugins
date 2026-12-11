import { WindowReadingTabsController } from "./itemTreeFilter.ts";
import { FTL_FILENAME, STYLESHEET_ID } from "./types.ts";
import type {
  BootstrapData,
  ChromeRegistrationHandle,
  ZoteroWindow,
} from "./types.ts";
import { ContextMenuController } from "./ui/contextMenu.ts";
import { ReaderToolbarController } from "./ui/readerToolbar.ts";
import { StatusColumnController } from "./ui/statusColumn.ts";

const XHTML_NS = "http://www.w3.org/1999/xhtml";
const L10N_SOURCE_NAME = "zotero-reading-tabs";

export class ReadingTabsPlugin {
  private rootURI = "";
  private chromeHandle: ChromeRegistrationHandle | null = null;
  private l10nRegistered = false;
  private notifierID: string | null = null;
  private windowControllers = new Map<ZoteroWindow, WindowReadingTabsController>();
  private readonly statusColumn: StatusColumnController;
  private readonly contextMenu: ContextMenuController;
  private readonly readerToolbar: ReaderToolbarController;

  constructor() {
    const notifyAllWindows = () => this.refreshAllWindows(true);
    this.statusColumn = new StatusColumnController(notifyAllWindows);
    this.contextMenu = new ContextMenuController(notifyAllWindows);
    this.readerToolbar = new ReaderToolbarController(notifyAllWindows);
  }

  public async startup(data: BootstrapData): Promise<void> {
    this.rootURI = data.rootURI;

    // 1. Register chrome content + Fluent L10n source dynamically (Zotero 7–10)
    this.registerChrome(data.rootURI);
    const windows = Zotero.getMainWindows?.() ?? [];
    this.registerL10nSource(data.rootURI, windows[0]);

    // 2. Inject FTL into any open windows before registering menus
    for (const win of windows) {
      try {
        win.MozXULElement?.insertFTLIfNeeded(FTL_FILENAME);
      } catch (err) {
        Zotero.logError(err);
      }
    }

    // 3. Register global Status column, right-click submenu, and PDF Reader toolbar pill
    await this.statusColumn.register();
    this.contextMenu.registerGlobal();
    this.readerToolbar.register();

    // 4. Observe Zotero item & collection changes to keep tab counts, filters, and reader pills live
    this.notifierID = Zotero.Notifier.registerObserver(
      {
        notify: (event, type, ids) => {
          if (type === "item" && (event === "add" || event === "modify" || event === "delete" || event === "trash" || event === "refresh")) {
            this.refreshAllWindows(true);
            this.readerToolbar.syncItems(ids);
          } else if (type === "collection-item" || type === "collection") {
            this.refreshAllWindows(false);
          }
        },
      },
      ["item", "collection", "collection-item"],
      "zotero-reading-tabs",
    );

    // 5. Mount into any already-open main windows
    for (const win of windows) {
      this.onMainWindowLoad(win);
    }
  }

  public onMainWindowLoad(win: ZoteroWindow): void {
    if (!win || this.windowControllers.has(win)) {
      return;
    }

    if (!this.l10nRegistered && this.rootURI) {
      this.registerL10nSource(this.rootURI, win);
    }

    try {
      win.MozXULElement?.insertFTLIfNeeded(FTL_FILENAME);
    } catch (err) {
      Zotero.logError(err);
    }

    this.injectStylesheet(win);
    this.contextMenu.attachWindowFallback(win);

    const controller = new WindowReadingTabsController(win);
    this.windowControllers.set(win, controller);
    controller.init();
  }

  public onMainWindowUnload(win: ZoteroWindow): void {
    const controller = this.windowControllers.get(win);
    if (controller) {
      controller.destroy();
      this.windowControllers.delete(win);
    }

    this.contextMenu.detachWindowFallback(win);
    this.removeStylesheet(win);
  }

  public async shutdown(): Promise<void> {
    for (const win of Array.from(this.windowControllers.keys())) {
      this.onMainWindowUnload(win);
    }

    if (this.notifierID) {
      try {
        Zotero.Notifier.unregisterObserver(this.notifierID);
      } catch (err) {
        Zotero.logError(err);
      } finally {
        this.notifierID = null;
      }
    }

    this.readerToolbar.unregister();
    this.contextMenu.unregisterGlobal();
    await this.statusColumn.unregister();
    this.unregisterL10nSource();

    if (this.chromeHandle) {
      try {
        this.chromeHandle.destruct();
      } catch (err) {
        Zotero.logError(err);
      } finally {
        this.chromeHandle = null;
      }
    }
  }

  private refreshAllWindows(reapplyFilter: boolean): void {
    for (const controller of this.windowControllers.values()) {
      controller.scheduleRefresh(reapplyFilter, 100);
    }
  }

  private registerChrome(rootURI: string): void {
    try {
      const aomStartup = Components.classes["@mozilla.org/addons/addon-manager-startup;1"]
        ?.getService(Components.interfaces.amIAddonManagerStartup) as
        | {
            registerChrome(
              manifestURI: unknown,
              entries: Array<string[]>,
            ): ChromeRegistrationHandle;
          }
        | undefined;

      if (!aomStartup) {
        return;
      }

      const manifestURI = Services.io.newURI(`${rootURI}manifest.json`);
      this.chromeHandle = aomStartup.registerChrome(manifestURI, [
        ["content", "zotero-reading-tabs", "chrome/content/"],
        ["locale", "zotero-reading-tabs", "en-US", "locale/en-US/"],
      ]);
    } catch (err) {
      Zotero.logError(err);
    }
  }

  private registerL10nSource(rootURI: string, win?: ZoteroWindow): void {
    if (this.l10nRegistered) {
      return;
    }

    try {
      const registry = win?.L10nRegistry ?? globalThis.L10nRegistry;
      const FileSource = win?.L10nFileSource ?? globalThis.L10nFileSource;
      if (!registry || !FileSource) {
        return;
      }

      const instance = registry.getInstance();
      try {
        instance.removeSources([L10N_SOURCE_NAME]);
      } catch {
        // Ignore if not previously registered
      }

      const source = new FileSource(
        L10N_SOURCE_NAME,
        "app",
        ["en-US"],
        `${rootURI}locale/{locale}/`,
      );
      instance.registerSources([source]);
      this.l10nRegistered = true;
    } catch (err) {
      Zotero.logError(err);
    }
  }

  private unregisterL10nSource(): void {
    if (!this.l10nRegistered) {
      return;
    }

    try {
      const win = Zotero.getMainWindows?.()?.[0];
      const registry = win?.L10nRegistry ?? globalThis.L10nRegistry;
      registry?.getInstance().removeSources([L10N_SOURCE_NAME]);
    } catch (err) {
      Zotero.logError(err);
    } finally {
      this.l10nRegistered = false;
    }
  }

  private injectStylesheet(win: ZoteroWindow): void {
    const doc = win.document;
    const existing = doc.getElementById(STYLESHEET_ID);
    if (existing) {
      existing.remove();
    }

    if (typeof __ZRT_STYLES_CSS__ === "string" && __ZRT_STYLES_CSS__.length > 0) {
      const style = doc.createElementNS(XHTML_NS, "style") as HTMLStyleElement;
      style.id = STYLESHEET_ID;
      style.textContent = __ZRT_STYLES_CSS__;
      (doc.head ?? doc.documentElement)?.appendChild(style);
      return;
    }

    const link = doc.createElementNS(XHTML_NS, "link") as HTMLLinkElement;
    link.id = STYLESHEET_ID;
    link.rel = "stylesheet";
    link.href = `${this.rootURI}chrome/content/styles/reading-tabs.css`;
    (doc.head ?? doc.documentElement)?.appendChild(link);
  }

  private removeStylesheet(win: ZoteroWindow): void {
    try {
      win.document.getElementById(STYLESHEET_ID)?.remove();
    } catch (err) {
      Zotero.logError(err);
    }
  }
}
