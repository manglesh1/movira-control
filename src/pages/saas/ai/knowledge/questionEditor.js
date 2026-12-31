export const EMPTY_GUIDED_QUESTION = {
  label: "",
  canonicalQuestion: "",
  answer: "",
  topic: "general",
  phrases: [],
  nextQuestionIds: [],
  actionLabel: "",
  actionUrl: "",
  priority: 100,
  enabled: true,
};

export function buildGuidedQuestionEditor(question = null, { duplicate = false } = {}) {
  const source = question || EMPTY_GUIDED_QUESTION;

  return {
    ...(duplicate ? {} : { publicId: source.publicId }),
    label: duplicate ? `${source.label} copy` : source.label,
    canonicalQuestion: duplicate ? `${source.canonicalQuestion} (copy)` : source.canonicalQuestion,
    answer: source.answer,
    topic: source.topic,
    actionLabel: source.actionLabel || "",
    actionUrl: source.actionUrl || "",
    priority: source.priority ?? 100,
    enabled: source.enabled !== false,
    // Phrase aliases are location-wide routing keys. Reusing them would make the
    // copied question impossible to save and would create ambiguous matches.
    phrasesText: duplicate ? "" : (source.phrases || []).join("\n"),
    nextQuestionIds: [...(source.nextQuestionIds || [])],
    isDuplicate: duplicate,
  };
}
