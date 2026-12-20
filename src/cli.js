import { getLatestRepositories, searchIssues, searchRepositories } from "./github.js";
import { createAnswer } from "./answer.js";

const [command, ...args] = process.argv.slice(2);

async function main() {
  if (command === "news") {
    const items = await getLatestRepositories(args.join(" "));
    console.log(JSON.stringify(items, null, 2));
    return;
  }
  if (command === "search") {
    const query = args.join(" ");
    const [repositories, issues] = await Promise.all([
      searchRepositories(query),
      searchIssues(query)
    ]);
    console.log(JSON.stringify([...repositories, ...issues], null, 2));
    return;
  }
  if (command === "ask") {
    const question = args.join(" ");
    const [repositories, issues] = await Promise.all([
      searchRepositories(question),
      searchIssues(question)
    ]);
    console.log(JSON.stringify(createAnswer(question, [...repositories, ...issues]), null, 2));
    return;
  }
  console.log("Usage:\n  npm run cli -- news [language]\n  npm run cli -- search <query>\n  npm run cli -- ask <question>");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
