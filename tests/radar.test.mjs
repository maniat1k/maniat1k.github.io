import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, rank, buildRadar, scoreDevelopers, refresh, CATEGORIES, WATCH } from '../scripts/refresh-radar.mjs';
const repo = (name, stars, extra = {}) => ({
  full_name:name, stargazers_count:stars, description:'example', owner:{login:name.split('/')[0],type:'User'}, created_at:'2026-12-01', license:{spdx_id:'MIT'}, ...extra
});
const now = '2027-01-01T12:00:00Z';
test('archive / fork / invalid repos excluded', () => {
  assert.equal(normalize(repo('x/a',100,{archived:true})),null);
  assert.equal(normalize(repo('x/b',100,{fork:true})),null);
  assert.equal(normalize(repo('x/<b>',100)),null);
});
test('rank deduplicates, uses stable tie break, distinguishes first observation', () => {
  const a=repo('x/a',10), b=repo('x/b',10);
  const list=rank([b,a,a].map(normalize));
  assert.deepEqual(list.map(r=>r.name),['x/a','x/b']);
  assert.equal(list[0].rankDelta,null);
  assert.equal(list[0].starDelta,null);
});
test('rank and star movements are independent, new repo has no comparison', () => {
  const previous=rank([repo('x/a',10),repo('x/b',9)].map(normalize));
  const current=rank([repo('x/a',11),repo('x/b',20),repo('x/c',2)].map(normalize),previous);
  assert.equal(current[0].rankDelta,1);
  assert.equal(current[0].starDelta,11);
  assert.equal(current[1].rankDelta,-1);
  assert.equal(current[1].starDelta,1);
  assert.equal(current[2].rankDelta,null);
});
test('top 10 cap, watch list guaranteed, rising/falling compare genuine observations', () => {
  const popular={agents:Array.from({length:15},(_,i)=>repo('x/r'+i,100-i))};
  const watch=WATCH.map((w,i)=>repo(w.name,10+i));
  const initial=buildRadar({popular,emerging:{agents:[repo('x/r1',99)]},watch,owners:[],previous:null,now});
  assert.equal(initial.rankings.all.length,10);
  assert.equal(initial.rankings.watch.length,3);
  assert.equal(initial.rising.length,0);
  assert.equal(initial.falling.length,0);
  assert.equal(initial.rankings.emerging.length,1);
  const next=buildRadar({popular:{agents:[repo('x/r0',200),repo('x/r1',95),repo('x/new',999)]},emerging:{},watch,owners:[],previous:initial,now:'2027-01-01T18:00:00Z'});
  assert.equal(next.rising[0].name,'x/r0');
  assert.equal(next.accelerating[0].name,'x/r0');
  assert.equal(next.accelerating[0].growthPercent,100);
  assert.equal(next.falling[0].name,'x/r1');
  assert.equal(next.rankings.all[0].starDelta,null);
  assert.equal(next.previous_at,now);
  assert.equal(next.rankings.data[0].name,'t8y2/dbx');
});
test('developer score uses top three non-fork non-archived repos and excludes organisations', () => {
  const result=scoreDevelopers([{name:'x',ownerType:'User',repos:[10,20,30,40].map((s,i)=>repo('x/r'+i,s)).concat(repo('x/fork',999,{fork:true}))},{name:'org',ownerType:'Organization',repos:[repo('org/a',999),repo('org/b',900)]}]);
  assert.equal(result.length,1);
  assert.equal(result[0].score,90);
  assert.equal(result[0].repos.length,3);
});
test('refresh uses all category searches, watchlist, and candidate owners with mock API', async () => {
  const urls=[];
  const fetcher=async url=>{
    urls.push(url);
    const u=new URL(url);
    if(u.pathname==='/search/repositories') return {ok:true,json:async()=>({items:[repo('x/tool',100)],incomplete_results:false})};
    if(u.pathname.startsWith('/repos/')) return {ok:true,json:async()=>repo(u.pathname.slice(7),500,{owner:{login:'org',type:'Organization'}})};
    return {ok:true,json:async()=>[repo('x/tool',100),repo('x/other',20)]};
  };
  const output=await refresh({fetcher,now});
  assert.equal(urls.filter(x=>x.includes('search/repositories')).length,CATEGORIES.length*2);
  assert.equal(urls.filter(x=>x.includes('created')).length,CATEGORIES.length);
  assert.equal(output.rankings.watch.length,3);
  assert.equal(output.developers[0].score,120);
});
test('API error or incomplete search aborts instead of publishing partial data', async () => {
  await assert.rejects(refresh({fetcher:async()=>({ok:false,status:403}),now}),/403/);
  await assert.rejects(refresh({fetcher:async()=>({ok:true,json:async()=>({items:[],incomplete_results:true})}),now}),/incompleta/);
});

test('general ranking filters licenses BEFORE taking ten, preserves the full category sample', () => {
  const invalid = [
    repo('x/unlicensed', 10000, {license:null}),
    repo('x/unknown', 9000, {license:{spdx_id:'NOASSERTION'}}),
    repo('x/sourceavailable', 8000, {license:{spdx_id:'BUSL-1.1'}}),
    repo('x/noncommercial', 7000, {license:{spdx_id:'CC-BY-NC-4.0'}})
  ];
  const licenses=['MIT','Apache-2.0','GPL-3.0','AGPL-3.0-only','BSD-3-Clause','MPL-2.0','ISC','MIT','MIT','MIT','MIT'];
  const eligible=licenses.map((spdx_id,i)=>repo('x/ok'+i,1000-i,{license:{spdx_id}}));
  const params={popular:{agents:[...invalid,...eligible]},emerging:{},watch:[],owners:[],now};
  const initial=buildRadar({...params,previous:{generated_at:now,snapshot:{all:[{name:'x/ok0',stars:10}]}}});
  assert.equal(initial.rankings.all.length,10);
  assert.equal(initial.snapshot.all.length,11);
  assert.equal(initial.snapshot.agents.length,15);
  assert.ok(initial.rankings.all.every(r=>r.name.startsWith('x/ok')));
  assert.equal(initial.rankings.all[0].name,'x/ok0');
  assert.equal(initial.rankings.all[0].rankDelta,null);
  assert.equal(initial.previous_at,null);
  const next=buildRadar({...params,previous:initial,now:'2027-01-01T18:00:00Z',popular:{agents:[...invalid,...eligible,repo('x/new',2000)]}});
  assert.equal(next.rankings.all[0].name,'x/new');
  assert.equal(next.rankings.all[1].rankDelta,-1);
  assert.equal(next.previous_at,now);
});
