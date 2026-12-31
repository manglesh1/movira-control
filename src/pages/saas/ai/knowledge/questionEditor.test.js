import assert from "node:assert/strict";
import test from "node:test";

import { buildGuidedQuestionEditor } from "./questionEditor.js";

const source = {
  publicId: "visit-planning",
  label: "Plan my visit",
  canonicalQuestion: "What should I know before my visit?",
  answer: "Tell me which activity you are considering.",
  topic: "visit planning",
  phrases: ["Help me plan my visit", "How can I prepare for my visit?"],
  nextQuestionIds: ["choose-activity"],
  priority: 100,
  enabled: true,
};

test("a copied guided question keeps reusable content but not unique matching phrases", () => {
  const copy = buildGuidedQuestionEditor(source, { duplicate: true });

  assert.equal(copy.publicId, undefined);
  assert.equal(copy.label, "Plan my visit copy");
  assert.equal(copy.canonicalQuestion, "What should I know before my visit? (copy)");
  assert.equal(copy.answer, source.answer);
  assert.equal(copy.phrasesText, "");
  assert.deepEqual(copy.nextQuestionIds, ["choose-activity"]);
  assert.equal(copy.isDuplicate, true);
});

test("editing a guided question retains its identity and matching phrases", () => {
  const editor = buildGuidedQuestionEditor(source);

  assert.equal(editor.publicId, "visit-planning");
  assert.equal(editor.phrasesText, "Help me plan my visit\nHow can I prepare for my visit?");
  assert.equal(editor.isDuplicate, false);
});
