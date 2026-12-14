// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { currentSection, questionOnCard } from "../src/lib/interview-flow.ts";

const sections = [
  { key: "one", title: "One", question: "?" },
  { key: "two", title: "Two", question: "?" },
];

test("a question must fill an open section of the card", () => {
  assert.equal(questionOnCard(sections, [], "one", false), true);
  assert.equal(questionOnCard(sections, ["one"], "two", false), true);
});

test("questions off the card are rejected", () => {
  assert.equal(questionOnCard(sections, [], "billing-tips", false), false); // not a section
  assert.equal(questionOnCard(sections, ["one"], "one", false), false); // already done
  assert.equal(questionOnCard(sections, [], "none", false), false); // no question but not finished
});

test("once every section is done, no question is needed", () => {
  assert.equal(questionOnCard(sections, ["one", "two"], "none", true), true);
});

test("current section is the first open one; none when all done", () => {
  assert.equal(currentSection(sections, ["one"])?.key, "two");
  assert.equal(currentSection(sections, ["one", "two"]), undefined);
});
