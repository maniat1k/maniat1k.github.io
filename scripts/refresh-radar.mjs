import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CATEGORIES = [
  { id: 'agents', label: 'IA agéntica', query: 'topic:ai-agents' },
  { id: 'devtools', label: 'Developer Tools', query: 'topic:developer-tools' },
  { id: 'devops', label: 'DevOps y automatización', query: 'topic:devops' },
  { id: 'linux', label: 'Linux', query: 'topic:linux' },
  { id: 'data', label: 'Bases de datos', query: 'topic:database-tools' },
  { id: 'mcp', label: 'MCP', query: 'topic:mcp' }
];
export const WATCH = [
  { name: 'stablyai/orca', categories: ['agents', 'devtools'] },
  { name: 'openai/codex', categories: ['agents', 'devtools'] },
  { name: 't8y2/dbx', categories: ['data', 'mcp', 'devtools'] }
];
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'radar.json');
const MAX = 10;
export const LICENSE_POLICY = 'osi-recognized-v1';
export const OPEN_LICENSES = new Set([
  'MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'ISC',
  'MPL-2.0', 'EPL-1.0', 'EPL-2.0', 'BSL-1.0', 'Zlib', 'Artistic-2.0',
  'GPL-2.0', 'GPL-3.0', 'LGPL-2.1', 'LGPL-3.0', 'AGPL-3.0',
  ...['GPL-2.0','GPL-3.0','LGPL-2.1','LGPL-3.0','AGPL-3.0'].flatMap(
    id => [id+'-only', id+'-or-later'])
]);

const sortStars = (a, b) => b.stars - a.stars || a.name.localeCompare(b.name);
const uniq = items => [...new Map(items.map(x => [x.name.toLowerCase(), x])).values()];
const valid = r => r && !r.archived && !r.fork && typeof r.full_name === 'string' && /^[\w.-]+\/[\w.-]+$/.test(r.full_name) && Number.isFinite(r.stargazers_count);
export function normalize(r) {
  if (!valid(r)) return null;
  return {
    name: r.full_name, description: r.description || '', stars: r.stargazers_count,
    license: r.license?.spdx_id || null, created: r.created_at,
    owner: r.owner?.login || r.full_name.split('/')[0], ownerType: r.owner?.type || ''
  };
}
export function rank(items, previous = []) {
  const old = new Map(previous.map((r, i) => [r.name.toLowerCase(), { rank: i + 1, stars: r.stars }]));
  return uniq(items).sort(sortStars).map((repo, i) => {
    const prior = old.get(repo.name.toLowerCase());
    return { ...repo, rank: i + 1, previousRank: prior?.rank ?? null,
      rankDelta: prior ? prior.rank - (i + 1) : null,
      starDelta: prior ? repo.stars - prior.stars : null };
  });
}
export function scoreDevelopers(owners) {
  return owners.filter(x => x.ownerType === 'User').map(x => {
    const repos = uniq(x.repos.map(normalize).filter(Boolean)).sort(sortStars).slice(0, 3);
    return { name: x.name, score: repos.reduce((sum, r) => sum + r.stars, 0), repos };
  }).filter(x => x.repos.length >= 2).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, MAX);
}
export function buildRadar({ popular, emerging, watch, owners, previous, now }) {
  const old = previous?.snapshot || {};
  const watched = watch.map(normalize).filter(Boolean);
  const group = Object.fromEntries(CATEGORIES.map(c => {
    const items = (popular[c.id] || []).map(normalize).filter(Boolean);
    items.push(...watched.filter(r => WATCH.find(w => w.name.toLowerCase() === r.name.toLowerCase())?.categories.includes(c.id)));
    return [c.id, rank(items, old[c.id])];
  }));
  const all = rank(Object.values(group).flat().filter(r => OPEN_LICENSES.has(r.license)),
    previous?.license_policy === LICENSE_POLICY ? old.all : []);
  const fresh = rank(Object.values(emerging).flat().map(normalize).filter(Boolean), old.emerging);
  const watchRanks = rank(watched, old.watch);
  const movers = all.filter(r => r.starDelta !== null);
  const snapshot = Object.fromEntries(Object.entries({ ...group, all, emerging: fresh, watch: watchRanks }).map(([id, list]) => [id, list.map(({ name, stars }) => ({ name, stars }))]));
  return {
    version: 1, license_policy: LICENSE_POLICY, generated_at: now, previous_at: previous?.license_policy === LICENSE_POLICY ? previous.generated_at : null,
    categories: CATEGORIES.map(({ id, label }) => ({ id, label })),
    rankings: Object.fromEntries(Object.entries({ ...group, all, emerging: fresh, watch: watchRanks }).map(([id, list]) => [id, list.slice(0, MAX)])),
    rising: movers.filter(r => r.starDelta > 0).sort((a,b) => b.starDelta - a.starDelta || sortStars(a,b)).slice(0, MAX),
    accelerating: movers.filter(r => r.starDelta > 0 && r.stars - r.starDelta >= 100)
      .map(r => ({ ...r, growthPercent: 100 * r.starDelta / (r.stars - r.starDelta) }))
      .sort((a,b) => b.growthPercent - a.growthPercent || sortStars(a,b)).slice(0, MAX),
    falling: movers.filter(r => r.starDelta < 0).sort((a,b) => a.starDelta - b.starDelta || sortStars(a,b)).slice(0, MAX),
    developers: scoreDevelopers(owners), snapshot
  };
}
async function github(endpoint, fetcher = fetch) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'maniat1k-open-source-radar' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  const response = await fetcher('https://api.github.com/' + endpoint, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error('GitHub API ' + response.status + ': ' + endpoint.split('?')[0]);
  return response.json();
}
export async function refresh({ fetcher = fetch, previous = null, now = new Date().toISOString() } = {}) {
  const popular = {}, emerging = {};
  const since = new Date(Date.parse(now) - 90 * 86400000).toISOString().slice(0,10);
  async function search(q) {
    const result = await github('search/repositories?' + new URLSearchParams({q,sort:'stars',order:'desc',per_page:'30'}), fetcher);
    if (result.incomplete_results || !Array.isArray(result.items)) throw new Error('Búsqueda incompleta; se conserva el radar anterior');
    return result.items;
  }
  for (const c of CATEGORIES) {
    const q = c.query + ' archived:false fork:false';
    popular[c.id] = await search(q);
    emerging[c.id] = await search(q + ' created:>=' + since);
  }
  const watch = [];
  for (const w of WATCH) watch.push(await github('repos/' + w.name, fetcher));
  const candidates = uniq([...Object.values(popular).flat(), ...Object.values(emerging).flat(), ...watch].map(normalize).filter(Boolean)).sort(sortStars);
  const names = [...new Set(candidates.filter(r => r.ownerType === 'User').map(r => r.owner))].slice(0, 10);
  const owners = [];
  for (const name of names) {
    const repos = await github('users/' + encodeURIComponent(name) + '/repos?per_page=100&sort=updated&direction=desc&type=owner', fetcher);
    if (!Array.isArray(repos)) throw new Error('Datos incompletos de desarrolladores');
    owners.push({ name, ownerType: 'User', repos });
  }
  return buildRadar({ popular, emerging, watch, owners, previous, now });
}
async function main() {
  let previous = null;
  try { previous = JSON.parse(await fs.readFile(OUT, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const data = await refresh({ previous });
  await fs.mkdir(path.dirname(OUT), {recursive:true});
  await fs.writeFile(OUT + '.tmp', JSON.stringify(data, null, 2) + '\n');
  await fs.rename(OUT + '.tmp', OUT);
  console.log('Radar actualizado:', data.generated_at);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
