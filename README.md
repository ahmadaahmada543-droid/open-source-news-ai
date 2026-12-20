# open-source-news-ai
A bilingual AI platform for discovering open-source news and answering GitHub-related questions.

## Private owner access

The web app requires an `ADMIN_PASSWORD` of at least 12 characters. Set it in the server
environment; never commit the password or API keys. Sessions use signed, HTTP-only,
SameSite cookies with a seven-day expiry. Login attempts are rate-limited.

```bash
ADMIN_PASSWORD='use-a-unique-strong-password' \
OLLAMA_HOST=http://127.0.0.1:11434 OLLAMA_MODEL=qwen-code npm start
```

After signing in, use **API keys** to create and revoke app keys. A newly created key is
shown once. Chat history is stored locally in the ignored `data/` directory.

## MVP features

- Searches public GitHub repositories and open issues
- Answers in Arabic or English
- Provides source links and relevance scores
- Includes a web interface, JSON API, and CLI
- Uses the public GitHub API without a paid model

## Run locally

```bash
ADMIN_PASSWORD='use-a-unique-strong-password' npm start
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
npm run ingest -- artificial intelligence
```

The app uses the configured Ollama model (`qwen-code` by default) for answers. It must
already be installed in your Ollama server.

Ingestion is available for GitHub, Wikipedia, Stack Exchange, arXiv, and Hacker News.
The corpus is stored in `data/corpus.jsonl`. Licensing and article text vary by source,
so review source licenses before fine-tuning or redistribution.

Export a local training dataset in JSONL format:

```bash
npm run prepare-training
```

## API integration

Create a key in the signed-in **API keys** panel. The OpenAI-compatible endpoint accepts
that Bearer key:

```bash
curl -X POST http://localhost:3000/v1/chat/completions \
  -H "Authorization: Bearer osai_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Write a Python HTTP server"}]}'
```

Security assistance is limited to authorized defensive work, secure coding, incident
response, and isolated practice labs. The small local Qwen model is not trained by this
project and will not match a large commercial coding model; larger model weights and
training require substantially more storage, compute, and licensed data.
