import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeReadingProgress,
  computeStatusCounts,
  cycleReadingStatus,
  getStatusSortKey,
  matchesTab,
  parseReadingStatus,
  parseSortKeyToStatus,
  writeReadingStatus,
} from "../src/statusStore.ts";

describe("parseReadingStatus", () => {
  it("defaults to 'not-read' when Extra is empty or missing", () => {
    assert.equal(parseReadingStatus(undefined), "not-read");
    assert.equal(parseReadingStatus(null), "not-read");
    assert.equal(parseReadingStatus(""), "not-read");
    assert.equal(parseReadingStatus("DOI: 10.1234/example"), "not-read");
  });

  it("parses Read, Reading, To Read, and Textbook(s) case-insensitively with surrounding whitespace", () => {
    assert.equal(parseReadingStatus("Read_Status: To Read"), "to-read");
    assert.equal(parseReadingStatus("  read_status :  to-read  "), "to-read");
    assert.equal(parseReadingStatus("Read_Status: Reading"), "reading");
    assert.equal(parseReadingStatus("  read_status :  read  "), "read");
    assert.equal(parseReadingStatus("Read_Status: Textbook"), "textbooks");
    assert.equal(parseReadingStatus("read_status: Textbooks"), "textbooks");
    assert.equal(parseReadingStatus("Read_Status: Not read"), "not-read");
  });

  it("parses status inside multi-line Extra fields", () => {
    const extra = [
      "Citation Key: smith2025",
      "arXiv: 2501.00001",
      "Read_Status: Reading",
      "PMID: 12345678",
    ].join("\n");
    assert.equal(parseReadingStatus(extra), "reading");
  });

  it("uses the last matching Read_Status line when duplicates exist", () => {
    const extra = "Read_Status: Reading\nDOI: 10.1000/abc\nRead_Status: Read";
    assert.equal(parseReadingStatus(extra), "read");
  });
});

describe("writeReadingStatus", () => {
  it("writes clean single-line status into an empty Extra field", () => {
    assert.equal(writeReadingStatus("", "to-read"), "Read_Status: To Read");
    assert.equal(writeReadingStatus("", "reading"), "Read_Status: Reading");
    assert.equal(writeReadingStatus(null, "read"), "Read_Status: Read");
    assert.equal(writeReadingStatus("", "textbooks"), "Read_Status: Textbook");
    assert.equal(writeReadingStatus("", "not-read"), "");
  });

  it("preserves unrelated Extra lines when adding, updating, or removing status", () => {
    const base = "Citation Key: doe2026\nDOI: 10.1000/xyz";
    const reading = writeReadingStatus(base, "reading");
    assert.equal(reading, "Citation Key: doe2026\nDOI: 10.1000/xyz\nRead_Status: Reading");

    const read = writeReadingStatus(reading, "read");
    assert.equal(read, "Citation Key: doe2026\nDOI: 10.1000/xyz\nRead_Status: Read");

    const reset = writeReadingStatus(read, "not-read");
    assert.equal(reset, base);
  });

  it("preserves CRLF line endings and deduplicates multiple Read_Status lines", () => {
    const extra = "Read_Status: Reading\r\nDOI: 10.1000/xyz\r\nRead_Status: Read";
    assert.equal(writeReadingStatus(extra, "read"), "Read_Status: Read\r\nDOI: 10.1000/xyz");
    assert.equal(writeReadingStatus(extra, "not-read"), "DOI: 10.1000/xyz");
  });
});

describe("cycleReadingStatus & sorting", () => {
  it("cycles Not read -> To Read -> Reading -> Read -> Not read and resets Textbooks to Not read", () => {
    assert.equal(cycleReadingStatus("not-read"), "to-read");
    assert.equal(cycleReadingStatus("to-read"), "reading");
    assert.equal(cycleReadingStatus("reading"), "read");
    assert.equal(cycleReadingStatus("read"), "not-read");
    assert.equal(cycleReadingStatus("textbooks"), "not-read");
  });

  it("produces ascending sort keys in logical reading order and round-trips", () => {
    const keys = [
      getStatusSortKey("textbooks"),
      getStatusSortKey("read"),
      getStatusSortKey("not-read"),
      getStatusSortKey("reading"),
      getStatusSortKey("to-read"),
    ].sort();
    assert.deepEqual(keys, ["0_not-read", "1_to-read", "2_reading", "3_read", "4_textbooks"]);
    assert.equal(parseSortKeyToStatus("0_not-read"), "not-read");
    assert.equal(parseSortKeyToStatus("1_to-read"), "to-read");
    assert.equal(parseSortKeyToStatus("2_reading"), "reading");
    assert.equal(parseSortKeyToStatus("3_read"), "read");
    assert.equal(parseSortKeyToStatus("4_textbooks"), "textbooks");
    assert.equal(parseSortKeyToStatus(""), null);
  });
});

describe("computeStatusCounts & matchesTab", () => {
  it("counts only regular items and buckets them accurately", () => {
    const counts = computeStatusCounts([
      { isRegularItem: true, extra: "" },
      { isRegularItem: true, extra: "Read_Status: Not read" },
      { isRegularItem: true, extra: "Read_Status: To Read" },
      { isRegularItem: true, extra: "Read_Status: Reading" },
      { isRegularItem: true, extra: "DOI: 10.1/a\nRead_Status: Read" },
      { isRegularItem: true, extra: "Read_Status: Read" },
      { isRegularItem: true, extra: "Read_Status: Textbook" },
      // Attachments and standalone notes must be ignored
      { isRegularItem: false, extra: "" },
      { isRegularItem: false, extra: "Read_Status: Read" },
    ]);

    assert.deepEqual(counts, {
      all: 7,
      "not-read": 2,
      "to-read": 1,
      reading: 1,
      read: 2,
      textbooks: 1,
    });
  });

  it("matches statuses cleanly against tabs", () => {
    assert.equal(matchesTab("not-read", "all"), true);
    assert.equal(matchesTab("to-read", "all"), true);
    assert.equal(matchesTab("reading", "all"), true);
    assert.equal(matchesTab("read", "all"), true);
    assert.equal(matchesTab("textbooks", "all"), true);
    assert.equal(matchesTab("to-read", "to-read"), true);
    assert.equal(matchesTab("textbooks", "textbooks"), true);
    assert.equal(matchesTab("reading", "reading"), true);
    assert.equal(matchesTab("reading", "read"), false);
    assert.equal(matchesTab("read", "reading"), false);
  });
});

describe("computeReadingProgress", () => {
  it("handles empty collections cleanly", () => {
    const progress = computeReadingProgress({
      all: 0,
      "not-read": 0,
      "to-read": 0,
      reading: 0,
      read: 0,
      textbooks: 0,
    });
    assert.deepEqual(progress, {
      readPercent: 0,
      readingPercent: 0,
      displayPercent: 0,
      total: 0,
      tooltip: "",
    });
  });

  it("computes two-segment percentages, rounded display label, and breakdown tooltip", () => {
    const progress = computeReadingProgress({
      all: 12,
      "not-read": 3,
      "to-read": 1,
      reading: 2,
      read: 5,
      textbooks: 1,
    });
    assert.equal(progress.displayPercent, 42);
    assert.ok(Math.abs(progress.readPercent - (5 / 12) * 100) < 0.001);
    assert.ok(Math.abs(progress.readingPercent - (2 / 12) * 100) < 0.001);
    assert.equal(progress.total, 12);
    assert.equal(progress.tooltip, "5 read · 2 reading · 1 to read · 3 not read · 1 textbooks");
  });

  it("handles 100% completed collections without overflowing", () => {
    const progress = computeReadingProgress({
      all: 8,
      "not-read": 0,
      "to-read": 0,
      reading: 0,
      read: 8,
      textbooks: 0,
    });
    assert.equal(progress.readPercent, 100);
    assert.equal(progress.readingPercent, 0);
    assert.equal(progress.displayPercent, 100);
    assert.equal(progress.tooltip, "8 read · 0 reading · 0 to read · 0 not read · 0 textbooks");
  });
});
