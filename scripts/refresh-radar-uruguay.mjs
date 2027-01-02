import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LICENSE_POLICY, OPEN_LICENSES, normalize, rank } from './refresh-radar.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'radar-uruguay.json');
export const COUNTRY_POLICY = 'uy-profile-location-v1';
export const DISCOVERY = [
  { query: 'location:Uruguay type:user', limit: 25 },
  { query: 'location:Montevideo type:user', limit: 25 },
  { query: 'location:Uruguay type:org', limit: 15 },
  { query: 'location:Montevideo type:org', limit: 15 }
];
// El responsable del portal confirmó expresamente su inclusión en la muestra.
export const CONFIRMED = ['maniat1k'];
const MAX_PAGES = 3;
const PAGE_SIZE = 100;
const safeLogin = login => typeof login === 'string' && /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(login);
export function declaresUruguay(location) {
  const value = typeof location === 'string' ? location.normalize('NFKC').trim() : '';
  return /\buruguay\b/i.test(value) || /^montevideo(?:\s*[,/-]\s*uy)?$/i.test(value);
}
async function github(endpoint, fetcher) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'maniat1k-open-source-radar-uruguay' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  const response = await fetcher('https://api.github.com/' + endpoint, {headers, signal: AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error('GitHub API ' + response.status + ': ' + endpoint.split('?')[0]);
  return response.json();
}
async function mapBatches(items, fn) {
  const results = [];
  for (let i = 0; i < items.length; i += 4) results.push(...await Promise.all(items.slice(i,i+4).map(fn)));
  return results;
}
export function buildUruguay({accounts, previous = null, now}) {
  const old = previous?.license_policy === LICENSE_POLICY && previous?.country_policy === COUNTRY_POLICY ? previous : null;
  const eligible = accounts.flatMap(a => a.repos
    .filter(r => r.private !== true && r.owner?.login?.toLowerCase() === a.login.toLowerCase())
    .map(normalize).filter(Boolean).filter(r => OPEN_LICENSES.has(r.license)));
  const all = rank(eligible, old?.snapshot?.all || []);
  return {
    version: 1, license_policy: LICENSE_POLICY, country_policy: COUNTRY_POLICY,
    generated_at: now, previous_at: old?.generated_at || null,
    sample: {
      accounts: accounts.map(({login, evidence, repos, capped}) => ({login, evidence, repositories_checked: repos.length, capped})),
      candidates: all.length
    },
    rankings: {all: all.slice(0,10)},
    snapshot: {all: all.map(({name,stars}) => ({name,stars}))}
  };
}
export async function refreshUruguay({fetcher=fetch, previous=null, now=new Date().toISOString()}={}) {
  const discovered = new Map(CONFIRMED.map(login => [login.toLowerCase(),login]));
  for (const {query,limit} of DISCOVERY) {
    const data = await github('search/users?' + new URLSearchParams({q:query,sort:'followers',order:'desc',per_page:String(limit)}),fetcher);
    if (data.incomplete_results || !Array.isArray(data.items)) throw new Error('Búsqueda de cuentas incompleta; se conserva Uruguay anterior');
    for (const item of data.items) if (safeLogin(item.login)) discovered.set(item.login.toLowerCase(),item.login);
  }
  const profiles = await mapBatches([...discovered.values()], async login => {
    const profile = await github('users/' + encodeURIComponent(login),fetcher);
    if (!profile || !safeLogin(profile.login) || profile.login.toLowerCase() !== login.toLowerCase() || !['User','Organization'].includes(profile.type))
      throw new Error('Perfil de cuenta incompleto: ' + login);
    const confirmed = CONFIRMED.some(x => x.toLowerCase() === profile.login.toLowerCase());
    if (!confirmed && !declaresUruguay(profile.location)) return null;
    return {login:profile.login,type:profile.type,evidence:confirmed?'confirmed-by-owner':'public-profile-location'};
  });
  const accounts = await mapBatches(profiles.filter(Boolean), async a => {
    const endpoint = a.type === 'Organization' ? 'orgs/' : 'users/';
    const args = {type:a.type === 'Organization'?'public':'owner',sort:'updated',direction:'desc',per_page:String(PAGE_SIZE)};
    const repos = [];
    let capped = false;
    for (let page = 1; page <= MAX_PAGES; page++) {
      const result = await github(endpoint+encodeURIComponent(a.login)+'/repos?'+new URLSearchParams({...args,page:String(page)}),fetcher);
      if (!Array.isArray(result)) throw new Error('Listado incompleto: ' + a.login);
      repos.push(...result);
      if (result.length < PAGE_SIZE) break;
      if (page === MAX_PAGES) capped = true;
    }
    return {...a,repos,capped};
  });
  const output = buildUruguay({accounts,previous,now});
  if (!output.rankings.all.length) throw new Error('No se encontraron repositorios elegibles; se conserva Uruguay anterior');
  return output;
}
async function main() {
  let previous = null;
  try { previous = JSON.parse(await fs.readFile(OUT,'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const data = await refreshUruguay({previous});
  await fs.mkdir(path.dirname(OUT),{recursive:true});
  await fs.writeFile(OUT+'.tmp',JSON.stringify(data,null,2)+'\n');
  await fs.rename(OUT+'.tmp',OUT);
  console.log('Radar Uruguay actualizado:',data.generated_at,'cuentas:',data.sample.accounts.length,'candidatos:',data.sample.candidates);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
