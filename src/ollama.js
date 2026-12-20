export async function askOllama(question, context, model = process.env.OLLAMA_MODEL || "qwen2.5-coder:3b") {
  const host = process.env.OLLAMA_HOST || "http://localhost:11434";
  const response = await fetch(`${host}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        {
          role: "system",
          content: "Answer in the same language as the user. Use only the supplied sources. Cite titles and URLs. If sources are insufficient, say so."
        },
        {
          role: "user",
          content: `Question:\n${question}\n\nSources:\n${context.map((item) => `- ${item.title}\n${item.text}\n${item.url}`).join("\n\n")}`
        }
      ]
    })
  });
  if (!response.ok) throw new Error(`Ollama ${response.status}: ${await response.text()}`);
  const data = await response.json();
  return data.message?.content || "";
}
