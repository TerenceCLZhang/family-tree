// Computes a PR risk score from changed files and records it as a label + comment.
// Runs on pull_request_target without executing PR code.
import { readFileSync } from 'node:fs';

const token = process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY;
const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
const number = event.pull_request?.number;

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

async function allFiles(prNumber) {
  const files = [];
  for (let page = 1; page <= 10; page += 1) {
    const batch = await request(`/pulls/${prNumber}/files?per_page=100&page=${page}`);
    files.push(...batch);
    if (batch.length < 100) break;
  }
  return files;
}

const files = await allFiles(number);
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
if (event.pull_request.head?.repo?.full_name !== repo) {
  add(20, 'from a fork');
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
  `## PR risk: ${level} (${score}/100)`,
  '',
  reasons.length > 0 ? reasons.map((reason) => `- ${reason}`).join('\n') : '- no risk factors detected',
  '',
  `Changed files: ${files.length} (+${additions} / -${deletions})`
].join('\n');

const comments = await request(`/issues/${number}/comments?per_page=100`);
const existingComment = comments.find((comment) => comment.body?.includes(marker));
if (existingComment) {
  await request(`/issues/comments/${existingComment.id}`, { method: 'PATCH', body: JSON.stringify({ body }) });
} else {
  await request(`/issues/${number}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
}
