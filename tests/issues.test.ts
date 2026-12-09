import test from "node:test";
import assert from "node:assert/strict";
import { parseLines } from "../src/parser.ts";

test("blank lines are reported with their line number", () => {
  const result = parseLines(["", '{"event":"delta","id":"a"}']);
  assert.equal(result.records.length, 1);
  assert.deepEqual(result.issues, [{ line: 1, reason: "empty line" }]);
});

test("invalid json is reported instead of thrown", () => {
  const result = parseLines(["{oops"]);
  assert.equal(result.records.length, 0);
  assert.equal(result.issues[0].reason, "invalid json");
});

test("a non object line is called out separately", () => {
  const result = parseLines(["[1,2,3]"]);
  assert.equal(result.issues[0].reason, "line is not an object");
});
