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
  function link(name, ownerOnly = false) {
    const el = node('a', 'radar-name', name);
    const p = ownerOnly ? (/^[\w.-]+$/.test(name) ? encodeURIComponent(name) : null) : safePath(name);
    if (p) el.href = 'https://github.com/' + p;
    return el;
  }
  function empty(list, message) { list.replaceChildren(node('li','radar-empty',message)); }
  function movement(value, unit) {
    if (value == null) return node('span','radar-change radar-meta','Sin comparación');
    const suffix = unit ? ' ' + unit : '';
    return node('span', 'radar-change ' + (value > 0 ? 'radar-up' : value < 0 ? 'radar-down' : 'radar-meta'), (value > 0 ? '↑ +' : value < 0 ? '↓ −' : '= ') + number.format(Math.abs(value)) + suffix);
  }
  function render(id, rows = [], mode = 'rank', message = 'No hay proyectos para mostrar.') {
    const list = get(id);
    list.replaceChildren();
    if (!rows.length) return empty(list,message);
    rows.forEach((r,i) => {
      const li = node('li'), desc = node('div'), metric = node('div','radar-metric');
      li.append(node('span','radar-number',String(i+1)));
      desc.append(link(r.name,mode === 'developer'));
      if (mode === 'developer') {
        for (const repo of r.repos) {
          const l = link(repo.name);
          l.className = 'radar-meta';
          const p = node('p','radar-description');
          p.append(l, document.createTextNode(' · ★ ' + number.format(repo.stars)));
          desc.append(p);
        }
        metric.append(node('span','','★ ' + number.format(r.score)));
      } else {
        if (r.description) desc.append(node('p','radar-description',r.description));
        desc.append(node('span','radar-meta',r.license && r.license !== 'NOASSERTION' ? r.license : 'Licencia no identificada'));
        metric.append(node('span','','★ ' + number.format(r.stars)));
        metric.append(mode === 'growth' ? node('span','radar-change radar-up','↑ +' + number.format(Math.round(r.growthPercent * 10) / 10) + '%') : mode === 'stars' ? movement(r.starDelta,'★') : movement(r.rankDelta,'puestos'));
        if (mode !== 'stars' && r.starDelta != null) metric.append(movement(r.starDelta,'★'));
      }
      li.append(desc,metric);list.append(li);
    });
  }
  function renderData(data) {
    if (!data || data.version !== 1 || !data.rankings || !Array.isArray(data.developers)) throw new Error('Datos del Radar no válidos');
    const f = new Intl.DateTimeFormat('es-UY',{dateStyle:'short',timeStyle:'short',timeZone:'America/Montevideo'});
    const formatDate = value => f.format(new Date(value));
    get('radar-date').textContent = 'Actualizado: ' + formatDate(data.generated_at) + (data.previous_at ? ' · Comparado con: ' + formatDate(data.previous_at) : ' · Primera captura, movimientos pendientes');
    const filter = get('radar-filter');
    const top = () => render('radar-top',data.rankings[filter.value] || []);
    filter.addEventListener('change',top);top();
    render('radar-emerging',data.rankings.emerging);
    render('radar-watch',data.rankings.watch);
    render('radar-rising',data.rising,'stars',data.previous_at?'Sin aumento de estrellas registrado.':'Disponible tras la próxima captura.');
    render('radar-accelerating',data.accelerating || [],'growth',data.previous_at?'Sin proyectos que cumplan el criterio de crecimiento.':'Disponible tras la próxima captura.');
    render('radar-falling',data.falling,'stars',data.previous_at?'Sin pérdida de estrellas registrada.':'Disponible tras la próxima captura.');
    render('radar-developers',data.developers,'developer');
  }
  fetch('data/radar.json').then(r => { if (!r.ok) throw new Error('No disponible'); return r.json(); }).then(renderData).catch(() => {
    get('radar-date').textContent = 'Los rankings aún no están disponibles. Volvé a consultar después de la próxima actualización.';
    for (const id of ['radar-top','radar-emerging','radar-watch','radar-rising','radar-falling','radar-accelerating','radar-developers']) empty(get(id),'Esperando datos de GitHub.');
  });
})();
