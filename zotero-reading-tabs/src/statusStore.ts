import type { ReadingProgress, ReadingStatus, StatusCounts, TabKey } from "./types.ts";

export const EXTRA_STATUS_KEY = "Read_Status";

const STATUS_LINE_REGEX = /^\s*Read_Status\s*:\s*(.*?)\s*$/i;

const EXTRA_VALUE_BY_STATUS: Record<Exclude<ReadingStatus, "not-read">, string> = {
  "to-read": "To Read",
  reading: "Reading",
  read: "Read",
  textbooks: "Textbook",
};

const CYCLE_NEXT: Record<ReadingStatus, ReadingStatus> = {
  "not-read": "to-read",
  "to-read": "reading",
  reading: "read",
  read: "not-read",
  textbooks: "not-read",
};

const SORT_KEY_BY_STATUS: Record<ReadingStatus, string> = {
  "not-read": "0_not-read",
  "to-read": "1_to-read",
  reading: "2_reading",
  read: "3_read",
  textbooks: "4_textbooks",
};

const STATUS_BY_SORT_KEY: Record<string, ReadingStatus> = {
  "0_not-read": "not-read",
  "1_to-read": "to-read",
  "2_reading": "reading",
  "3_read": "read",
  "4_textbooks": "textbooks",
};

/**
 * Parses a Zotero item's `Extra` field and returns its normalized ReadingStatus.
 * Missing or unrecognized values safely default to `"not-read"`.
 */
export function parseReadingStatus(extra: string | null | undefined): ReadingStatus {
  if (!extra) {
    return "not-read";
  }

  let resolved: ReadingStatus = "not-read";
  const lines = extra.split(/\r?\n/);

  for (const line of lines) {
    const match = STATUS_LINE_REGEX.exec(line);
    if (!match) {
      continue;
    }

    const rawValue = (match[1] ?? "").trim().toLowerCase();
    if (rawValue === "to read" || rawValue === "to-read") {
      resolved = "to-read";
    } else if (rawValue === "reading") {
      resolved = "reading";
    } else if (rawValue === "read") {
      resolved = "read";
    } else if (rawValue === "textbook" || rawValue === "textbooks") {
      resolved = "textbooks";
    } else {
      resolved = "not-read";
    }
  }

  return resolved;
}

/**
 * Produces an updated `Extra` field string for the given ReadingStatus.
 * - `"reading"` / `"read"` writes `Read_Status: Reading` or `Read_Status: Read`
 *   in place of the first existing `Read_Status:` line (or appends it cleanly).
 * - `"not-read"` removes any `Read_Status:` lines so unread papers stay uncluttered.
 * - All unrelated lines (DOIs, arXiv IDs, BibTeX keys, notes) are preserved intact.
 */
export function writeReadingStatus(
  extra: string | null | undefined,
  status: ReadingStatus,
): string {
  const source = extra ?? "";
  const eol = source.includes("\r\n") ? "\r\n" : "\n";

  if (!source.trim()) {
    if (status === "not-read") {
      return "";
    }
    return `${EXTRA_STATUS_KEY}: ${EXTRA_VALUE_BY_STATUS[status]}`;
  }

  const lines = source.split(/\r?\n/);
  const result: string[] = [];
  let inserted = false;

  for (const line of lines) {
    if (STATUS_LINE_REGEX.test(line)) {
      if (status !== "not-read" && !inserted) {
        result.push(`${EXTRA_STATUS_KEY}: ${EXTRA_VALUE_BY_STATUS[status]}`);
        inserted = true;
      }
      // Drop duplicate or removed Read_Status lines
      continue;
    }
    result.push(line);
  }

  if (status !== "not-read" && !inserted) {
    // Avoid introducing extra blank lines at the end when appending
    while (result.length > 0 && result[result.length - 1] === "") {
      result.pop();
    }
    result.push(`${EXTRA_STATUS_KEY}: ${EXTRA_VALUE_BY_STATUS[status]}`);
  }

  // Trim trailing empty lines left behind if a Read_Status line was removed
  if (status === "not-read") {
    while (result.length > 0 && result[result.length - 1] === "") {
      result.pop();
    }
    while (result.length > 0 && result[0] === "") {
      result.shift();
    }
  }

  return result.join(eol);
}

/**
 * Cycles reading progression: Not read -> To Read -> Reading -> Read -> Not read.
 * Textbooks resets to Not read when clicked.
 */
export function cycleReadingStatus(current: ReadingStatus): ReadingStatus {
  return CYCLE_NEXT[current];
}

/**
 * Returns a deterministic sortable string for Zotero's ItemTree column sorting.
 */
export function getStatusSortKey(status: ReadingStatus): string {
  return SORT_KEY_BY_STATUS[status];
}

/**
 * Converts a sort key back into a ReadingStatus (returns null for non-regular rows).
 */
export function parseSortKeyToStatus(sortKey: string): ReadingStatus | null {
  return STATUS_BY_SORT_KEY[sortKey] ?? null;
}

/**
 * Returns whether a paper with `status` should be shown under `tab`.
 */
export function matchesTab(status: ReadingStatus, tab: TabKey): boolean {
  return tab === "all" || status === tab;
}

/**
 * Computes live badge counts across a scoped collection or library.
 * Non-regular items (attachments, standalone notes, annotations) are excluded.
 */
export function computeStatusCounts(
  items: ReadonlyArray<{ isRegularItem: boolean; extra: string | null | undefined }>,
): StatusCounts {
  const counts: StatusCounts = {
    all: 0,
    "not-read": 0,
    "to-read": 0,
    reading: 0,
    read: 0,
    textbooks: 0,
  };

  for (const item of items) {
    if (!item.isRegularItem) {
      continue;
    }
    const status = parseReadingStatus(item.extra);
    counts.all += 1;
    counts[status] += 1;
  }

  return counts;
}

/**
 * Computes two-segment reading progress percentages and tooltip breakdown
 * for the currently scoped collection or library.
 */
export function computeReadingProgress(counts: StatusCounts): ReadingProgress {
  const total = Math.max(0, counts.all);
  if (total === 0) {
    return {
      readPercent: 0,
      readingPercent: 0,
      displayPercent: 0,
      total: 0,
      tooltip: "",
    };
  }

  const readPercent = Math.min(100, Math.max(0, (counts.read / total) * 100));
  const readingPercent = Math.min(
    100 - readPercent,
    Math.max(0, (counts.reading / total) * 100),
  );
  const displayPercent = Math.round(readPercent);
  const tooltip = `${counts.read} read · ${counts.reading} reading · ${counts["to-read"]} to read · ${counts["not-read"]} not read · ${counts.textbooks} textbooks`;

  return {
    readPercent,
    readingPercent,
    displayPercent,
    total,
    tooltip,
  };
}
