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
