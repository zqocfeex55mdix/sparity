import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";

export type StreamRecord = {
  event: string;
  id: string;
  ts: number;
  payload: Record<string, unknown>;
};

export type ParseIssue = {
  line: number;
  reason: string;
};

export type ParseResult = {
  records: StreamRecord[];
  issues: ParseIssue[];
};

const REQUIRED_STRING_FIELDS = ["event", "id"] as const;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseRecord(
  raw: string,
  line: number,
): { record: StreamRecord | null; issue: ParseIssue | null } {
  const text = raw.trim();
  if (text.length === 0) {
    return { record: null, issue: { line, reason: "empty line" } };
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(text);
  } catch {
    return { record: null, issue: { line, reason: "invalid json" } };
  }

  if (!isPlainObject(decoded)) {
    return { record: null, issue: { line, reason: "line is not an object" } };
  }

  for (const field of REQUIRED_STRING_FIELDS) {
    const value = decoded[field];
    if (typeof value !== "string" || value.trim().length === 0) {
      return { record: null, issue: { line, reason: `missing string field "${field}"` } };
    }
  }

  const rawTs = decoded.ts;
  const ts = typeof rawTs === "number" && Number.isFinite(rawTs) ? rawTs : 0;
  const payload = isPlainObject(decoded.payload) ? decoded.payload : {};

  return {
    record: {
      event: (decoded.event as string).trim(),
      id: (decoded.id as string).trim(),
      ts,
      payload,
    },
    issue: null,
  };
}

export function parseLines(lines: string[]): ParseResult {
  const records: StreamRecord[] = [];
  const issues: ParseIssue[] = [];
  lines.forEach((raw, index) => {
    const { record, issue } = parseRecord(raw, index + 1);
    if (record) {
      records.push(record);
    }
    if (issue) {
      issues.push(issue);
    }
  });
  return { records, issues };
}

export async function parseStream(source: Readable): Promise<ParseResult> {
  const records: StreamRecord[] = [];
  const issues: ParseIssue[] = [];
  const reader = createInterface({ input: source, crlfDelay: Infinity });
  let line = 0;
  for await (const raw of reader) {
    line += 1;
    const { record, issue } = parseRecord(raw, line);
    if (record) {
      records.push(record);
    }
    if (issue) {
      issues.push(issue);
    }
  }
  return { records, issues };
}

export async function parseFile(path: string): Promise<ParseResult> {
  return parseStream(createReadStream(path, { encoding: "utf8" }));
}

export function filterByEvent(records: StreamRecord[], event: string | null): StreamRecord[] {
  if (!event) {
    return records;
  }
  return records.filter((record) => record.event === event);
}

export function countByEvent(records: StreamRecord[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const record of records) {
    counts[record.event] = (counts[record.event] ?? 0) + 1;
  }
  return counts;
}

export function collectIds(records: StreamRecord[]): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const record of records) {
    if (seen.has(record.id)) {
      continue;
    }
    seen.add(record.id);
    ids.push(record.id);
  }
  return ids;
}
