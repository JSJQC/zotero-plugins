import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ZoteroCollection, ZoteroItem, ZoteroPane } from "../src/types.ts";
import {
  buildStatusSearch,
  getScopedRegularItems,
  setItemsReadingStatus,
} from "../src/zoteroData.ts";

function makeFakeItem(id: number, extra: string, isRegular = true): ZoteroItem {
  return {
    id,
    key: `KEY${id}`,
    libraryID: 1,
    deleted: false,
    isRegularItem: () => isRegular,
    getField: (field: string) => (field === "extra" ? extra : ""),
    setField: () => {},
    save: async () => id,
    saveTx: async () => id,
  };
}

function makeFakeCollection(id: number, items: ZoteroItem[]): ZoteroCollection {
  return {
    id,
    key: `COL${id}`,
    libraryID: 1,
    getChildItems: () => items,
    getChildCollections: () => [],
  };
}

describe("getScopedRegularItems (Zotero 10 multi-collection + fallback)", () => {
  it("computes deduplicated union across multiple selected collections in Zotero 10", async () => {
    (globalThis as unknown as { Zotero: { Prefs: { get: () => boolean } } }).Zotero = {
      Prefs: { get: () => false },
    };

    const sharedPaper = makeFakeItem(1, "Read_Status: Reading");
    const paperA = makeFakeItem(2, "");
    const paperB = makeFakeItem(3, "Read_Status: Read");
    const noteItem = makeFakeItem(4, "", false);

    const colA = makeFakeCollection(10, [sharedPaper, paperA, noteItem]);
    const colB = makeFakeCollection(11, [sharedPaper, paperB]);

    const pane: ZoteroPane = {
      getSelectedLibraryID: () => 1,
      getSelectedCollection: () => false,
      getSelectedCollections: () => [colA, colB],
      getSelectedSearch: () => false,
      getSelectedItems: () => [],
      getCollectionTreeRow: () => ({ isCollection: () => true }),
    };

    const items = await getScopedRegularItems(pane);
    assert.ok(items !== null);
    assert.deepEqual(
      items.map((i) => i.id).sort((a, b) => a - b),
      [1, 2, 3],
    );
  });

  it("falls back to getSelectedCollection on Zotero 7–9", async () => {
    (globalThis as unknown as { Zotero: { Prefs: { get: () => boolean } } }).Zotero = {
      Prefs: { get: () => false },
    };

    const col = makeFakeCollection(20, [makeFakeItem(7, "Read_Status: Read")]);
    const pane: ZoteroPane = {
      getSelectedLibraryID: () => 1,
      getSelectedCollection: () => col,
      getSelectedSearch: () => false,
      getSelectedItems: () => [],
      getCollectionTreeRow: () => ({ isCollection: () => true }),
    };

    const items = await getScopedRegularItems(pane);
    assert.ok(items !== null);
    assert.deepEqual(
      items.map((i) => i.id),
      [7],
    );
  });

  it("returns null for Trash and Feed views so the tab bar hides cleanly", async () => {
    const trashPane: ZoteroPane = {
      getSelectedLibraryID: () => 1,
      getSelectedCollection: () => false,
      getSelectedItems: () => [],
      getCollectionTreeRow: () => ({ isTrash: () => true }),
    };
    assert.equal(await getScopedRegularItems(trashPane), null);
  });

  it("loads library root regular items cleanly when getSelectedSearch is absent (Zotero 10)", async () => {
    const paper1 = makeFakeItem(11, "");
    const paper2 = makeFakeItem(12, "Read_Status: Reading");
    const attachment = makeFakeItem(13, "", false);

    (globalThis as unknown as {
      Zotero: { Items: { getAll: () => Promise<ZoteroItem[]> } };
    }).Zotero = {
      Items: {
        getAll: async () => [paper1, paper2, attachment],
      },
    };

    const libraryPane: ZoteroPane = {
      getSelectedLibraryID: () => 1,
      getSelectedCollection: () => false,
      getSelectedCollections: () => [],
      getSelectedSavedSearch: () => false,
      getSelectedItems: () => [],
      getCollectionTreeRow: () => ({ isLibrary: () => true }),
    };

    const items = await getScopedRegularItems(libraryPane);
    assert.ok(items !== null);
    assert.deepEqual(
      items.map((i) => i.id),
      [11, 12],
    );
  });
});

describe("buildStatusSearch (SQLite prefix-collision & child-item safeguard)", () => {
  it("prevents Read_Status: Read from matching Read_Status: Reading and excludes child item types", () => {
    class FakeSearch {
      public libraryID = 0;
      public conditions: Array<[string, string | undefined, string | undefined]> = [];
      constructor(opts?: { libraryID?: number }) {
        if (opts?.libraryID !== undefined) {
          this.libraryID = opts.libraryID;
        }
      }
      addCondition(c: string, op?: string, val?: string) {
        this.conditions.push([c, op, val]);
      }
      async search() {
        return [];
      }
    }

    (globalThis as unknown as { Zotero: { Search: typeof FakeSearch } }).Zotero = {
      Search: FakeSearch,
    };

    assert.equal(buildStatusSearch("all", 1), null);

    const baseExclusions: Array<[string, string | undefined, string | undefined]> = [
      ["joinMode", "all", undefined],
      ["itemType", "isNot", "attachment"],
      ["itemType", "isNot", "note"],
      ["itemType", "isNot", "annotation"],
    ];

    const toRead = buildStatusSearch("to-read", 1) as unknown as FakeSearch;
    assert.deepEqual(toRead.conditions, [
      ...baseExclusions,
      ["extra", "contains", "Read_Status: To Read"],
    ]);

    const reading = buildStatusSearch("reading", 1) as unknown as FakeSearch;
    assert.deepEqual(reading.conditions, [
      ...baseExclusions,
      ["extra", "contains", "Read_Status: Reading"],
    ]);

    const read = buildStatusSearch("read", 1) as unknown as FakeSearch;
    assert.deepEqual(read.conditions, [
      ...baseExclusions,
      ["extra", "contains", "Read_Status: Read"],
      ["extra", "doesNotContain", "Read_Status: Reading"],
    ]);

    const textbooks = buildStatusSearch("textbooks", 1) as unknown as FakeSearch;
    assert.deepEqual(textbooks.conditions, [
      ...baseExclusions,
      ["extra", "contains", "Read_Status: Textbook"],
    ]);

    const notRead = buildStatusSearch("not-read", 1) as unknown as FakeSearch;
    assert.deepEqual(notRead.conditions, [
      ...baseExclusions,
      ["extra", "doesNotContain", "Read_Status: Read"],
      ["extra", "doesNotContain", "Read_Status: To Read"],
      ["extra", "doesNotContain", "Read_Status: Textbook"],
    ]);

    const fieldsSearch = buildStatusSearch("to-read", 1, {
      text: "quantum",
      mode: "fields",
    }) as unknown as FakeSearch;
    assert.deepEqual(fieldsSearch.conditions, [
      ...baseExclusions,
      ["extra", "contains", "Read_Status: To Read"],
      ["quicksearch-fields", "contains", "quantum"],
    ]);

    const quotedEverythingSearch = buildStatusSearch("textbooks", 1, {
      text: '  "linear algebra  ',
      mode: "everything",
    }) as unknown as FakeSearch;
    assert.deepEqual(quotedEverythingSearch.conditions, [
      ...baseExclusions,
      ["extra", "contains", "Read_Status: Textbook"],
      ["quicksearch-everything", "contains", "linear algebra"],
    ]);

    const blankQuickSearch = buildStatusSearch("reading", 1, {
      text: "   ",
      mode: "titleCreatorYear",
    }) as unknown as FakeSearch;
    assert.deepEqual(blankQuickSearch.conditions, [
      ...baseExclusions,
      ["extra", "contains", "Read_Status: Reading"],
    ]);
  });
});

describe("setItemsReadingStatus (Zotero DB transaction safety)", () => {
  it("uses saveTx() outside executeTransaction for single-item updates", async () => {
    let inTx = false;
    let txCalls = 0;
    let saveCalls = 0;
    let saveTxCalls = 0;
    let storedExtra = "DOI: 10.1000/test";

    (globalThis as unknown as { Zotero: { DB: { executeTransaction: (fn: () => Promise<void>) => Promise<void> } } }).Zotero = {
      DB: {
        executeTransaction: async (fn) => {
          txCalls += 1;
          inTx = true;
          try {
            await fn();
          } finally {
            inTx = false;
          }
        },
      },
    };

    const item: ZoteroItem = {
      id: 101,
      key: "K101",
      libraryID: 1,
      isRegularItem: () => true,
      getField: () => storedExtra,
      setField: (_f, v) => {
        storedExtra = v;
      },
      save: async () => {
        saveCalls += 1;
        return 101;
      },
      saveTx: async () => {
        if (inTx) {
          throw new Error("saveTx() must not be called inside executeTransaction()");
        }
        saveTxCalls += 1;
        return 101;
      },
    };

    const changed = await setItemsReadingStatus([item], "reading");
    assert.equal(changed, 1);
    assert.equal(txCalls, 0);
    assert.equal(saveCalls, 0);
    assert.equal(saveTxCalls, 1);
    assert.equal(storedExtra, "DOI: 10.1000/test\nRead_Status: Reading");
  });

  it("uses save() (never saveTx()) inside executeTransaction for bulk updates", async () => {
    let inTx = false;
    let txCalls = 0;
    let saveCalls = 0;
    let saveTxCalls = 0;
    const extras: Record<number, string> = { 201: "", 202: "Read_Status: Reading" };

    (globalThis as unknown as { Zotero: { DB: { executeTransaction: (fn: () => Promise<void>) => Promise<void> } } }).Zotero = {
      DB: {
        executeTransaction: async (fn) => {
          txCalls += 1;
          inTx = true;
          try {
            await fn();
          } finally {
            inTx = false;
          }
        },
      },
    };

    const makeStateful = (id: number): ZoteroItem => ({
      id,
      key: `K${id}`,
      libraryID: 1,
      isRegularItem: () => true,
      getField: () => extras[id] ?? "",
      setField: (_f, v) => {
        extras[id] = v;
      },
      save: async () => {
        assert.equal(inTx, true, "save() must run inside executeTransaction()");
        saveCalls += 1;
        return id;
      },
      saveTx: async () => {
        if (inTx) {
          throw new Error("saveTx() must not be called inside executeTransaction()");
        }
        saveTxCalls += 1;
        return id;
      },
    });

    const changed = await setItemsReadingStatus([makeStateful(201), makeStateful(202)], "read");
    assert.equal(changed, 2);
    assert.equal(txCalls, 1);
    assert.equal(saveCalls, 2);
    assert.equal(saveTxCalls, 0);
    assert.equal(extras[201], "Read_Status: Read");
    assert.equal(extras[202], "Read_Status: Read");
  });
});
