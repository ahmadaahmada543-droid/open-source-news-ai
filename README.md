# open-source-news-ai
A bilingual AI platform for discovering open-source news and answering GitHub-related questions.

## MVP features

- Searches public GitHub repositories and open issues
- Answers in Arabic or English
- Provides source links and relevance scores
- Includes a web interface, JSON API, and CLI
- Uses the public GitHub API without a paid model

## Run locally

```bash
npm start
```

Open `http://localhost:3000`.

Optional: set `GITHUB_TOKEN` to raise GitHub API limits.

## CLI

```bash
npm run cli -- news javascript
npm run cli -- search machine learning
npm run cli -- ask "How can I build a chatbot?"
npm run cli -- ask "كيف أبني مساعداً ذكياً؟"
```

## Local open model and data ingestion

The project can use a free open-source model through [Ollama](https://ollama.com):

```bash
ollama pull qwen2.5-coder:3b
npm run ingest -- artificial intelligence
npm start
```

Then call `http://localhost:3000/api/rag?q=How%20does%20RAG%20work%3F`.

Ingestion is available for GitHub, Wikipedia, Stack Exchange, arXiv, and Hacker News.
The corpus is stored in `data/corpus.jsonl`. Licensing and article text vary by source,
so review source licenses before fine-tuning or redistribution.

Export a local training dataset in JSONL format:

```bash
npm run prepare-training
```

## API integration

Set `OPEN_SOURCE_AI_API_KEY` before starting the server to protect external clients.
The OpenAI-compatible endpoint accepts a Bearer key:

```bash
curl -X POST http://localhost:3000/v1/chat/completions \
  -H "Authorization: Bearer YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Write a Python HTTP server"}]}'
```
