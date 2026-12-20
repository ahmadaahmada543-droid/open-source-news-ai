const GITHUB_API = "https://api.github.com";

export async function githubRequest(path, token = process.env.GITHUB_TOKEN) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "open-source-news-ai",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${GITHUB_API}${path}`, { headers });
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status}: ${await response.text()}`);
  }
  return response.json();
}

export async function searchRepositories(query, language) {
  const parts = [`${query}`];
  if (language) parts.push(`language:${language}`);
  const data = await githubRequest(
    `/search/repositories?q=${encodeURIComponent(parts.join(" "))}&sort=updated&order=desc&per_page=10`
  );
  return data.items.map((item) => ({
    title: item.full_name,
    description: item.description || "",
    url: item.html_url,
    stars: item.stargazers_count,
    language: item.language,
    updatedAt: item.updated_at,
    sourceType: "repository"
  }));
}

export async function searchIssues(query) {
  const data = await githubRequest(
    `/search/issues?q=${encodeURIComponent(`${query} is:issue is:open`)}&sort=updated&order=desc&per_page=10`
  );
  return data.items.map((item) => ({
    title: item.title,
    description: item.body ? item.body.slice(0, 500) : "",
    url: item.html_url,
    state: item.state,
    updatedAt: item.updated_at,
    sourceType: "issue"
  }));
}

export async function getLatestRepositories(language = "") {
  const query = language ? `stars:>10 language:${language}` : "stars:>10";
  return searchRepositories(query, "");
}
