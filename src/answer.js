function detectLanguage(text) {
  return /[\u0600-\u06FF]/.test(text) ? "ar" : "en";
}

function normalize(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ");
}

function overlapScore(question, result) {
  const terms = new Set(normalize(question).split(/\s+/).filter((term) => term.length > 2));
  const haystack = normalize(`${result.title} ${result.description}`);
  if (!terms.size) return 0;
  let hits = 0;
  for (const term of terms) if (haystack.includes(term)) hits++;
  return hits / terms.size;
}

export function createAnswer(question, sources) {
  const language = detectLanguage(question);
  const ranked = [...sources]
    .map((source) => ({ source, score: overlapScore(question, source) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  if (!ranked.length) {
    return {
      language,
      answer: language === "ar"
        ? "لم أجد مصادر عامة مرتبطة بالسؤال حالياً."
        : "No relevant public sources were found right now.",
      sources: []
    };
  }

  if (language === "ar") {
    const names = ranked.map(({ source }) => source.title).join("، ");
    return {
      language,
      answer: `وجدت مصادر مفتوحة مرتبطة بسؤالك، وأهم النتائج هي: ${names}. راجع المصادر أدناه للتأكد من التفاصيل وتاريخ التحديث.`,
      sources: ranked.map(({ source, score }) => ({ ...source, relevance: Number(score.toFixed(2)) }))
    };
  }

  const names = ranked.map(({ source }) => source.title).join(", ");
  return {
    language,
    answer: `I found public sources related to your question. The strongest matches are: ${names}. Check the citations below for details and current status.`,
    sources: ranked.map(({ source, score }) => ({ ...source, relevance: Number(score.toFixed(2)) }))
  };
}
