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
  function render(data, descriptions) {
    if (!data || data.version !== 1 || data.license_policy !== 'osi-recognized-v1' || !Array.isArray(data.rankings?.all) || !Array.isArray(data.snapshot?.all)) throw new Error('Datos inválidos');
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
  Promise.all([readJson('data/radar.json'),readJson('data/radar-descriptions.manual.json').catch(()=>({}))])
    .then(([data,descriptions])=>render(data,descriptions)).catch(()=>{
      get('radar-date').textContent='Los rankings aún no están disponibles.';
      empty('Esperando datos de GitHub. Volvé a consultar más tarde.');
    });
})();
