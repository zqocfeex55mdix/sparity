import test from "node:test";
import assert from "node:assert/strict";
import {
  collectIds,
  countByEvent,
  filterByEvent,
  parseLines,
  parseRecord,
} from "../src/parser.ts";
import { formatResult, parseArgs } from "../src/cli.ts";

test("a well formed line becomes a record", () => {
  const { record, issue } = parseRecord('{"event":"delta","id":"evt-1","ts":1714660263000}', 7);
  assert.equal(issue, null);
  assert.equal(record?.event, "delta");
  assert.equal(record?.id, "evt-1");
  assert.equal(record?.ts, 1714660263000);
});

test("a missing timestamp falls back to zero", () => {
  const { record } = parseRecord('{"event":"delta","id":"evt-2","ts":"soon"}', 1);
  assert.equal(record?.ts, 0);
});

test("payload keys survive but unknown top level keys do not", () => {
  const { record } = parseRecord('{"event":"snapshot","id":"evt-3","payload":{"shell":"bash"},"extra":1}', 1);
  assert.deepEqual(record?.payload, { shell: "bash" });
  assert.equal(record && "extra" in record, false);
});

test("bad lines are collected as issues with line numbers", () => {
  const result = parseLines([
    '{"event":"delta","id":"evt-4"}',
    "not json",
    '{"event":"delta"}',
    "",
  ]);
  assert.equal(result.records.length, 1);
  assert.deepEqual(
    result.issues.map((issue) => issue.line),
    [2, 3, 4],
  );
});

test("filtering keeps only the requested event", () => {
  const result = parseLines([
    '{"event":"delta","id":"a"}',
    '{"event":"snapshot","id":"b"}',
    '{"event":"delta","id":"c"}',
  ]);
  const filtered = filterByEvent(result.records, "delta");
  assert.deepEqual(
    filtered.map((record) => record.id),
    ["a", "c"],
  );
});

test("counts and ids collapse duplicates", () => {
  const result = parseLines([
    '{"event":"delta","id":"a"}',
    '{"event":"delta","id":"a"}',
    '{"event":"snapshot","id":"b"}',
  ]);
  assert.deepEqual(countByEvent(result.records), { delta: 2, snapshot: 1 });
  assert.deepEqual(collectIds(result.records), ["a", "b"]);
});

test("cli defaults are stable", () => {
  const options = parseArgs(["stream.log"]);
  assert.deepEqual(options, { file: "stream.log", event: null, ids: false, json: false, limit: 20 });
});

test("cli rejects a flag without a value", () => {
  assert.throws(() => parseArgs(["stream.log", "--event"]), /--event needs a value/);
});

test("table output ends with a summary line", () => {
  const result = parseLines(['{"event":"delta","id":"a","ts":1714660263000}']);
  const output = formatResult(result, { file: "-", event: "delta", ids: false, json: false, limit: 20 });
  assert.match(output, /delta\ta\t2024-05-02T14:31:03.000Z/);
  assert.match(output, /1 record\(s\), 0 issue\(s\) \[delta=1\]/);
});
