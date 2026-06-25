#!/usr/bin/env node
import type { Readable } from "node:stream";
import { collectIds, countByEvent, filterByEvent, parseFile, parseStream } from "./parser.ts";
import type { ParseResult, StreamRecord } from "./parser.ts";

const USAGE = [
  "usage: sparity <file|-> [--event name] [--ids] [--json] [--limit n]",
  "",
  "  file      newline-delimited json file, or - for stdin",
  "  --event   only keep records with this event name",
  "  --ids     print unique record ids instead of rows",
  "  --json    emit the full result as json",
  "  --limit   cap the number of printed rows (default 20)",
].join("\n");

export type Options = {
  file: string;
  event: string | null;
  ids: boolean;
  json: boolean;
  limit: number;
};

export function parseArgs(argv: string[]): Options {
  const options: Options = { file: "", event: null, ids: false, json: false, limit: 20 };
  const rest: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--event") {
      const value = argv[index + 1];
      if (!value) {
        throw new Error("--event needs a value");
      }
      options.event = value;
      index += 1;
    } else if (token === "--limit") {
      const value = Number(argv[index + 1]);
      if (!Number.isInteger(value) || value < 1) {
        throw new Error("--limit needs a positive integer");
      }
      options.limit = value;
      index += 1;
    } else if (token === "--ids") {
      options.ids = true;
    } else if (token === "--json") {
      options.json = true;
    } else if (token.startsWith("--")) {
      throw new Error(`unknown flag: ${token}`);
    } else {
      rest.push(token);
    }
  }

  if (rest.length !== 1) {
    throw new Error("expected exactly one input file");
  }
  options.file = rest[0];
  return options;
}

function formatRow(record: StreamRecord): string {
  const stamp = record.ts > 0 ? new Date(record.ts).toISOString() : "no-timestamp";
  const payloadKeys = Object.keys(record.payload).sort().join(",");
  return `${record.event}\t${record.id}\t${stamp}\t${payloadKeys || "-"}`;
}

export function formatResult(result: ParseResult, options: Options): string {
  const selected = filterByEvent(result.records, options.event);

  if (options.json) {
    return JSON.stringify(
      { records: selected, issues: result.issues, counts: countByEvent(selected) },
      null,
      2,
    );
  }

  if (options.ids) {
    return collectIds(selected).join("\n");
  }

  const lines: string[] = ["event\tid\tts\tpayload-keys"];
  for (const record of selected.slice(0, options.limit)) {
    lines.push(formatRow(record));
  }

  const counts = countByEvent(selected);
  const summary = Object.keys(counts)
    .sort()
    .map((key) => `${key}=${counts[key]}`)
    .join(" ");

  lines.push("");
  lines.push(
    `${selected.length} record(s), ${result.issues.length} issue(s)${summary ? ` [${summary}]` : ""}`,
  );
  if (selected.length > options.limit) {
    lines.push(`showing first ${options.limit}; raise --limit to see more`);
  }
  return lines.join("\n");
}

async function readInput(file: string): Promise<ParseResult> {
  if (file === "-") {
    return parseStream(process.stdin as Readable);
  }
  return parseFile(file);
}

export async function main(argv: string[]): Promise<number> {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${USAGE}`);
    return 1;
  }

  let result: ParseResult;
  try {
    result = await readInput(options.file);
  } catch (error) {
    console.error(`cannot read ${options.file}: ${(error as Error).message}`);
    return 2;
  }

  const output = formatResult(result, options);
  if (output.length > 0) {
    console.log(output);
  }
  return result.records.length === 0 ? 2 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const code = await main(process.argv.slice(2));
  process.exitCode = code;
}
