// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { answersOnSection, currentSection, MAX_ANSWERS_PER_SECTION } from "../src/lib/interview-flow.ts";

type M = { role: "assistant" | "user"; text: string; at: string; kind?: "redirect" | "upload" | "check"; section?: string };
const a = (section: string, kind?: M["kind"]): M => ({ role: "assistant", text: "q", at: "", section, kind });
const u = (kind?: M["kind"]): M => ({ role: "user", text: "ans", at: "", kind });
const sections = [
  { key: "one", title: "One", question: "?" },
  { key: "two", title: "Two", question: "?" },
];

test("counts answers since the builder started on the section", () => {
  assert.equal(answersOnSection([a("one"), u(), a("two"), u()], "two"), 1);
  assert.equal(answersOnSection([a("one"), u(), a("two"), u(), a("two"), u(), a("two"), u()], "two"), 3);
});

test("third answer on a section hits the cap", () => {
  const msgs = [a("one"), u(), a("one"), u(), a("one"), u()];
  assert.ok(answersOnSection(msgs, "one") >= MAX_ANSWERS_PER_SECTION);
});

test("off-topic messages and uploads don't use up follow-ups", () => {
  assert.equal(answersOnSection([a("one"), u(), a("one", "redirect"), u()], "one"), 1);
  assert.equal(answersOnSection([a("one"), u("upload"), a("one"), u()], "one"), 1);
});

test("old untagged messages start the count fresh", () => {
  assert.equal(answersOnSection([{ role: "assistant", text: "q", at: "" }, u(), u()], "one"), 0);
  assert.equal(answersOnSection([{ role: "assistant", text: "q", at: "" }, u(), a("one"), u()], "one"), 1);
});

test("current section is the first open one; none when all done", () => {
  assert.equal(currentSection(sections, ["one"])?.key, "two");
  assert.equal(currentSection(sections, ["one", "two"]), undefined);
});
