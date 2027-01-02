import test from 'node:test';
import assert from 'node:assert/strict';
import { declaresUruguay, buildUruguay, refreshUruguay, DISCOVERY } from '../scripts/refresh-radar-uruguay.mjs';
const now='2027-01-01T18:00:00Z';
const repo=(owner,name,stars,extra={})=>({full_name:owner+'/'+name,owner:{login:owner,type:'User'},stargazers_count:stars,license:{spdx_id:'MIT'},...extra});
test('geography uses location, not nationality or repo text',()=>{
  for(const location of ['Uruguay','Montevideo, Uruguay','Montevideo','MONTEVIDEO, UY','Salto, Uruguay']) assert.ok(declaresUruguay(location));
  for(const location of ['Montevideo, MN','Argentina','USA',null,'uruguayan','']) assert.equal(declaresUruguay(location),false);
});
test('filter before top ten, exclude private, fork, archived, restrictive and other-owned repos',()=>{
  const repos=Array.from({length:12},(_,i)=>repo('uy','r'+i,100-i));
  repos.push(repo('uy','fork',999,{fork:true}),repo('uy','archive',998,{archived:true}),repo('uy','private',997,{private:true}),repo('uy','closed',996,{license:{spdx_id:'NOASSERTION'}}),repo('other','r',995));
  const d=buildUruguay({accounts:[{login:'uy',evidence:'public-profile-location',repos,capped:false}],now});
  assert.equal(d.rankings.all.length,10);assert.equal(d.snapshot.all.length,12);
  assert.equal(d.rankings.all[0].name,'uy/r0');
  assert.ok(d.rankings.all.every(r=>r.rankDelta===null));
});
test('Uruguay previous comparison is separate and policy-safe',()=>{
  const accounts=[{login:'uy',repos:[repo('uy','a',90),repo('uy','b',100)]}];
  const first=buildUruguay({accounts,now});
  const next=buildUruguay({accounts:[{login:'uy',repos:[repo('uy','a',101),repo('uy','b',100)]}],previous:first,now:'2027-01-02T00:00:00Z'});
  assert.equal(next.rankings.all[0].rankDelta,1);assert.equal(next.rankings.all[0].starDelta,11);
  assert.equal(buildUruguay({accounts,previous:{...first,country_policy:'different'},now}).previous_at,null);
});
test('discover users and organizations; include confirmed owner without boosting rank',async()=>{
  const requests=[];
  const fetcher=async url=>{
    const u=new URL(url);requests.push(u.pathname);
    let body;
    if(u.pathname==='/search/users') body={incomplete_results:false,items:[{login:'local'},{login:'outside'},{login:'org'}]};
    else if(u.pathname==='/users/maniat1k') body={login:'maniat1k',location:null,type:'User'};
    else if(u.pathname==='/users/local') body={login:'local',location:'Montevideo, Uruguay',type:'User'};
    else if(u.pathname==='/users/outside') body={login:'outside',location:'Montevideo, MN',type:'User'};
    else if(u.pathname==='/users/org') body={login:'org',location:'Uruguay',type:'Organization'};
    else if(u.pathname==='/users/maniat1k/repos') body=[repo('maniat1k','wintop',1)];
    else if(u.pathname==='/users/local/repos') body=[repo('local','tool',20)];
    else if(u.pathname==='/orgs/org/repos') body=[repo('org','tool',40)];
    else throw new Error(u.pathname);
    return {ok:true,json:async()=>body};
  };
  const d=await refreshUruguay({fetcher,now});
  assert.equal(requests.filter(x=>x==='/search/users').length,DISCOVERY.length);
  assert.deepEqual(d.rankings.all.map(x=>x.name),['org/tool','local/tool','maniat1k/wintop']);
  assert.ok(!requests.includes('/users/outside/repos'));
  assert.equal(d.sample.accounts.find(a=>a.login==='maniat1k').evidence,'confirmed-by-owner');
});
test('incomplete search or HTTP error aborts without output',async()=>{
  await assert.rejects(refreshUruguay({fetcher:async()=>({ok:true,json:async()=>({items:[],incomplete_results:true})}),now}),/incompleta/);
  await assert.rejects(refreshUruguay({fetcher:async()=>({ok:false,status:403}),now}),/403/);
});
