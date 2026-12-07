import { ReadingTabsPlugin } from "./plugin.ts";
import type { BootstrapData, ZoteroWindow } from "./types.ts";

let pluginInstance: ReadingTabsPlugin | null = null;

export function install(): void {
  // No one-time install migration needed
}

export function uninstall(): void {
  // Statuses live cleanly in Zotero Extra fields; nothing to purge on uninstall
}

export async function startup(data: BootstrapData): Promise<void> {
  if (pluginInstance) {
    await pluginInstance.shutdown();
  }
  pluginInstance = new ReadingTabsPlugin();
  await pluginInstance.startup(data);
}

export function onMainWindowLoad({ window }: { window: ZoteroWindow }): void {
  pluginInstance?.onMainWindowLoad(window);
}

export function onMainWindowUnload({ window }: { window: ZoteroWindow }): void {
  pluginInstance?.onMainWindowUnload(window);
}

export async function shutdown(): Promise<void> {
  if (pluginInstance) {
    await pluginInstance.shutdown();
    pluginInstance = null;
  }
}
