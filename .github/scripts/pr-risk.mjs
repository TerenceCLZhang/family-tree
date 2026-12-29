// Requests the code owner's review and posts a risk score comment on each PR.
// Uses only the GitHub API; never executes PR code.
import { readFileSync } from 'node:fs';

const token = process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY;
const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
const number = Number(event.pull_request?.number ?? event.inputs?.pr_number);
const owner = 'TerenceCLZhang';

if (!token || !repo || !number) {
  throw new Error('GITHUB_TOKEN, GITHUB_REPOSITORY, and PR number are required');
}

const api = `https://api.github.com/repos/${repo}`;
const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'pr-risk-scorer',
  'X-GitHub-Api-Version': '2022-11-28'
};

async function request(path, options = {}) {
  const response = await fetch(`${api}${path}`, { ...options, headers });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`${options.method ?? 'GET'} ${path} failed (${response.status}): ${body}`);
  }
  return response.status === 204 ? null : response.json();
}

const pr = await request(`/pulls/${number}`);
const fromFork = pr.head?.repo?.full_name !== repo;
if (fromFork) {
  console.log('Fork PR: GITHUB_TOKEN is read-only, skipping review request, labels, and comment.');
  process.exit(0);
}

// Request code owner's review on PRs opened by others (GitHub disallows self-review).
let review = 'skipped (opened by the code owner)';
const alreadyRequested = (pr.requested_reviewers ?? []).some((user) => user.login === owner);
if (pr.user?.login === owner) {
  review = 'skipped (opened by the code owner)';
} else if (pr.draft) {
  review = 'pending (draft PR)';
} else if (alreadyRequested) {
  review = `already requested from @${owner}`;
} else {
  try {
    await request(`/pulls/${number}/requested_reviewers`, {
      method: 'POST',
      body: JSON.stringify({ reviewers: [owner] })
    });
    review = `requested from @${owner}`;
  } catch (error) {
    review = `could not request from @${owner} (${error.message})`;
  }
}

const files = [];
for (let page = 1; page <= 10; page += 1) {
  const batch = await request(`/pulls/${number}/files?per_page=100&page=${page}`);
  files.push(...batch);
  if (batch.length < 100) break;
}
const additions = files.reduce((sum, file) => sum + file.additions, 0);
const deletions = files.reduce((sum, file) => sum + file.deletions, 0);
const churn = additions + deletions;
const reasons = [];
let score = 0;

function add(points, reason) {
  score += points;
  reasons.push(`+${points} ${reason}`);
}

if (churn > 500) add(35, `large diff (${churn} changed lines)`);
else if (churn > 200) add(25, `medium-large diff (${churn} changed lines)`);
else if (churn > 50) add(15, `moderate diff (${churn} changed lines)`);
else if (churn > 0) add(5, `small diff (${churn} changed lines)`);

if (files.length > 15) add(15, `${files.length} files changed`);
else if (files.length > 6) add(10, `${files.length} files changed`);
else if (files.length > 1) add(5, `${files.length} files changed`);

const paths = files.map((file) => file.filename);
if (paths.some((path) => path.startsWith('.github/') || path === 'eslint.config.mjs')) {
  add(25, 'touches CI/CD or repo automation config');
}
if (paths.some((path) => /(^|\/)package(-lock)?\.json$/.test(path))) {
  add(20, 'touches dependencies or lockfiles');
}
if (paths.some((path) => path.startsWith('backend/src/'))) {
  add(15, 'touches backend API/data logic');
}
if (paths.some((path) => path.startsWith('data/'))) {
  add(10, 'touches live data directory');
}

score = Math.min(score, 100);
const level = score >= 55 ? 'high' : score >= 25 ? 'medium' : 'low';
const label = `risk/${level}`;

for (const name of ['risk/low', 'risk/medium', 'risk/high']) {
  await request('/labels', {
    method: 'POST',
    body: JSON.stringify({ name, color: name === 'risk/high' ? 'd93f0b' : name === 'risk/medium' ? 'fbca04' : '0e8a16' })
  }).catch((error) => {
    if (!error.message.includes('(422)')) throw error;
  });
}

const currentLabels = await request(`/issues/${number}/labels?per_page=100`);
for (const existing of currentLabels) {
  if (existing.name.startsWith('risk/') && existing.name !== label) {
    await request(`/issues/${number}/labels/${encodeURIComponent(existing.name)}`, { method: 'DELETE' });
  }
}
await request(`/issues/${number}/labels`, {
  method: 'POST',
  body: JSON.stringify({ labels: [label] })
});

const marker = '<!-- pr-risk-score -->';
const body = [
  marker,
  `## PR triage: ${level} risk (${score}/100)`,
  '',
  `- **Auto review:** ${review}`,
  `- **Risk factors:**${reasons.length > 0 ? '' : ' none detected'}`,
  ...reasons.map((reason) => `  - ${reason}`),
  `- **Changed files:** ${files.length} (+${additions} / -${deletions})`
].join('\n');

const comments = await request(`/issues/${number}/comments?per_page=100`);
const existingComment = comments.find((comment) => comment.body?.includes(marker));
if (existingComment) {
  await request(`/issues/comments/${existingComment.id}`, { method: 'PATCH', body: JSON.stringify({ body }) });
} else {
  await request(`/issues/${number}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
}
