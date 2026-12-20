function arabic(text) {
  return /[\u0600-\u06FF]/.test(text);
}

export function chatFallback(question) {
  const text = question.trim();
  const lower = text.toLowerCase();
  if (!text) return "";

  if (/^(مرحبا|مرحـب|اهلا|أهلا|السلام عليكم|hi|hello|hey)/.test(lower)) {
    return arabic(text)
      ? "أهلاً بك! أنا مساعد محلي يدعم العربية والإنجليزية والبرمجة. اسألني عن البرمجة، الشرح، أو البحث في المصادر."
      : "Hello! I support English, Arabic, and programming help. Ask me a question or request code.";
  }
  if (/gold|ذهب|سعر الذهب|ذهب اليوم/.test(lower)) {
    return arabic(text)
      ? "لسعر الذهب الدقيق أحتاج مصدراً سوقياً حيّاً، لأن السعر يتغير حسب البلد والعيار والمنطقة. أدخل اسم الدولة والعيار (مثل 21 أو 24) للحصول على نتيجة أدق، ولا تتعامل مع هذه الجلسة كمصدر تسعير استثماري."
      : "Gold prices change by country, currency, karat, and market. I need a live precious-metals source for an exact quote. Tell me your country and karat (18K, 21K, or 24K) for a more useful answer.";
  }
  if (/كود|code|برمج|javascript|python|typescript|java|html|css|api/.test(lower)) {
    return arabic(text)
      ? "أقدر أساعدك في كتابة الكود وتصحيح الأخطاء وتحسينه. أرسل اللغة، بيئة التشغيل، الكود أو الخطأ المطلوب، وما النتيجة المتوقعة."
      : "I can help write, debug, explain, or optimize code. Send the language, runtime, code or error, and the expected result.";
  }
  if (/من أنت|who are you|what are you/.test(lower)) {
    return arabic(text)
      ? "أنا المساعد المحلي لمشروع open-source-news-ai، أدمج RAG ببيانات المصادر، وأستعمل نموذجاً مفتوحاً عبر Ollama عندما يكون متاحاً."
      : "I am the local assistant for open-source-news-ai. I combine source-based RAG and can use an open model through Ollama when available.";
  }
  return arabic(text)
    ? "فهمت سؤالك، لكني احتاج ربط نموذج Ollama أو مصدراً مفهرساً مرتبطاً به لإجابة محددة. يمكنك تشغيل ollama pull qwen2.5-coder:3b ثم تشغيل Ollama."
    : "I understand the request, but I need an Ollama model or relevant indexed source for a specific answer. Install Ollama and run ollama pull qwen2.5-coder:3b.";
}
