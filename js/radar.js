(() => {
  'use strict';
  const number = new Intl.NumberFormat('es-UY');
  const get = id => document.getElementById(id);
  const node = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  };
  const safePath = name => typeof name === 'string' && /^[\w.-]+\/[\w.-]+$/.test(name) ? name.split('/').map(encodeURIComponent).join('/') : null;
  const empty = message => get('radar-top').replaceChildren(node('li','radar-empty',message));
  function movement(value, unit) {
    if (value == null) return null;
    if (value === 0) return node('span','radar-change radar-meta',unit === 'posiciones' ? 'Posición estable' : 'Sin cambios');
    return node('span','radar-change ' + (value > 0 ? 'radar-up' : 'radar-down'), (value > 0 ? '↑ +' : '↓ −') + number.format(Math.abs(value)) + ' ' + (Math.abs(value) === 1 ? (unit === 'posiciones' ? 'posición' : 'estrella') : unit));
  }
  const openLicenses = new Set([
    'MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'ISC',
    'MPL-2.0', 'EPL-1.0', 'EPL-2.0', 'BSL-1.0', 'Zlib', 'Artistic-2.0',
    'GPL-2.0', 'GPL-3.0', 'LGPL-2.1', 'LGPL-3.0', 'AGPL-3.0',
    ...['GPL-2.0','GPL-3.0','LGPL-2.1','LGPL-3.0','AGPL-3.0'].flatMap(
      id => [id+'-only', id+'-or-later'])
  ]);
  function render(data, descriptions, scope) {
    if (!data || data.version !== 1 || data.license_policy !== 'osi-recognized-v1' || !Array.isArray(data.rankings?.all) || !Array.isArray(data.snapshot?.all)) throw new Error('Datos inválidos');
    if (scope === 'uruguay' && (data.country_policy !== 'uy-profile-location-v1' || !Array.isArray(data.sample?.accounts))) throw new Error('Datos de Uruguay inválidos');
    if (scope === 'uruguay') {
      get('radar-country-info').textContent = 'Talento nacional: proyectos de cuentas con ubicación pública en Uruguay o Montevideo, o con pertenencia confirmada. Muestra: ' + number.format(data.sample.accounts.length) + ' cuentas · ' + number.format(data.sample.candidates) + ' repositorios elegibles. No es un censo ni acredita nacionalidad.';
    }
    const date = new Intl.DateTimeFormat('es-UY',{dateStyle:'short',timeStyle:'short',timeZone:'America/Montevideo'});
    get('radar-date').textContent = 'Actualizado: ' + date.format(new Date(data.generated_at)) + (data.previous_at ? ' · Comparación con ' + date.format(new Date(data.previous_at)) : ' · Primera captura');
    const list=get('radar-top');
    list.replaceChildren();
    const top = data.rankings.all.filter(r => openLicenses.has(r.license)).slice(0,10);
    if (!top.length) return empty('No hay proyectos con licencia reconocida para mostrar.');
    for (const r of top) {
      const path=safePath(r.name);
      if (!path) continue;
      const li=node('li'),details=node('div'),metric=node('div','radar-metric');
      const link=node('a','radar-name',r.name);
      link.href='https://github.com/'+path;
      details.append(link,node('p','radar-description',descriptions[r.name.toLowerCase()] || 'Descripción en español pendiente. Consultá el repositorio.'));
      details.append(node('span','radar-meta','Licencia: ' + (r.license && r.license !== 'NOASSERTION' ? r.license : 'No identificada')));
      metric.append(node('span','','★ '+number.format(r.stars)));
      const rank=movement(r.rankDelta,'posiciones'), stars=movement(r.starDelta,'estrellas');
      if (rank) metric.append(rank);
      if (stars && r.starDelta !== 0) metric.append(stars);
      if (rank === null && stars === null) metric.append(node('span','radar-change radar-meta','Sin comparación'));
      li.append(node('span','radar-number',String(r.rank)),details,metric);
      list.append(li);
    }
  }
  const readJson = path => fetch(path).then(r=>{if (!r.ok) throw new Error('No disponible');return r.json();});
  const descriptions = readJson('data/radar-descriptions.manual.json').catch(()=>({}));
  const formats = {
    global:{file:'data/radar.json',title:'Top 10 Global',method:'Fuente: GitHub · Orden por estrellas dentro de la muestra del Radar. Actualización cada 6 horas; movimientos respecto a la captura anterior con el mismo criterio de licencias.'},
    uruguay:{file:'data/radar-uruguay.json',title:'Top 10 Uruguay',method:'Fuente: GitHub · Muestra de cuentas descubiertas por ubicación declarada y seguidores, más cuentas confirmadas; hasta 300 repositorios recientes por cuenta. Orden por estrellas sin prioridad editorial. Actualización cada 6 horas; movimientos respecto a la captura uruguaya anterior.'}
  };
  const cache = new Map();
  function dataFor(scope) {
    if (!cache.has(scope)) cache.set(scope,readJson(formats[scope].file).catch(error=>{cache.delete(scope);throw error;}));
    return cache.get(scope);
  }
  let selected;
  async function select(scope, changeURL=false) {
    if (!formats[scope]) return;
    selected=scope;
    const format=formats[scope];
    for (const key of Object.keys(formats)) {
      const button=get('radar-'+key);
      button.classList.toggle('active',key===scope);
      button.setAttribute('aria-pressed',String(key===scope));
    }
    get('ranking-title').textContent=format.title;
    get('radar-method').textContent=format.method;
    const info=get('radar-country-info');
    info.hidden=scope!=='uruguay';
    info.textContent=scope==='uruguay'?'Proyectos de código abierto de cuentas vinculadas a Uruguay.':'';
    get('radar-date').textContent='Cargando datos del Radar…';
    get('radar-top').replaceChildren();
    if (changeURL) {
      const url=new URL(window.location.href);
      if (scope==='uruguay') url.searchParams.set('radar','uruguay');
      else url.searchParams.delete('radar');
      window.history.replaceState(null,'',url.href);
    }
    try {
      const [data,words]=await Promise.all([dataFor(scope),descriptions]);
      if (selected===scope) render(data,words,scope);
    } catch {
      if (selected!==scope) return;
      get('radar-date').textContent='Los rankings aún no están disponibles.';
      empty('Esperando datos de GitHub. Volvé a consultar más tarde.');
    }
  }
  for (const scope of Object.keys(formats)) get('radar-'+scope).addEventListener('click',()=>select(scope,true));
  select(new URLSearchParams(window.location.search).get('radar')==='uruguay'?'uruguay':'global');
})();
