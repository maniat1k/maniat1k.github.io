# Maniat1k Portfolio

Sitio estatico personal publicado en GitHub Pages.

## Desarrollo local

1. `npm install`
2. `npm run blog:build`
3. `npm run feeds:build`
4. `npm run dev`
5. Abrir `http://localhost:4173`

## Estructura principal

- `index.html`: layout y secciones.
- `css/style.css`: estilos globales.
- `js/script.js`: comportamiento principal (Projects + About/Skills).
- `js/blog.js`: render de notas tecnicas en home y pagina de blog.
- `js/feed-loader.js`: grilla social (Instagram/YouTube/GitHub).
- `js/dev-log.js`: render de commits desde JSON estatico.
- `data/`: fuentes estaticas (`projects.json`, `pinned.json`, `devlog.json`, `github_languages.json`, `github_project_cards.json`, `all.json`).
- `blog/`: articulos fuente en Markdown con frontmatter YAML.
- `scripts/refresh-github-projects.mjs`: build de datos de GitHub (repos, pinned, commits, skills, cards).
- `scripts/build-blog.mjs`: build de `data/blog.json` a partir de archivos Markdown.
- `scripts/feeds/fetch-feeds.mjs`: build de feeds sociales (Instagram/YouTube) + merge opcional de cards GitHub.
- `.github/workflows/feeds.yml`: automatizacion en Actions.

## Content workflow

### GitHub repos (actualizacion automatica)

- La seccion **Projects** se alimenta de `data/projects.json`.
- El badge **Pinned** se alimenta de `data/pinned.json` (GitHub GraphQL pinnedItems reales).
- El **Dev Log** se alimenta de `data/devlog.json`.
- **Skills/Focus** agrega idiomas de GitHub desde `data/github_languages.json` sin romper la base estatica de LinkedIn.
- El feed **GitHub** (cards) se alimenta de `data/github_project_cards.json`.
- Todo se actualiza con `npm run refresh:github`.

## Stats strip (data-driven)

- Fuente editable local:
  - `data/profile_metrics.json`: `experience_start_date` (o `experience_start_year`) y `analysis_testing_hours`.
  - `data/automations.json`: usar `count` o `items` para calcular automatizaciones.
- Archivo auto-generado:
  - `data/stats.json` (no editar manualmente).
- Generacion:
  - `npm run stats:build`
  - incluido en `npm run refresh:data` y en `.github/workflows/feeds.yml`.

## Notas tecnicas (Markdown)

- Fuente editable local:
  - `blog/*.md`
- Frontmatter requerido:
  - `title`
  - `date`
  - `summary`
- Frontmatter opcional:
  - `tags`
- Archivo auto-generado:
  - `data/blog.json` (no editar manualmente)
- Generacion:
  - `npm run blog:build`
  - incluido en `npm run refresh:data` y en `.github/workflows/feeds.yml`

## Feeds sociales

El build `npm run feeds:build` genera:

- `data/instagram.json`
- `data/youtube.json`
- `data/all.json`
- (opcional) merge de `data/github_project_cards.json` dentro de `data/all.json`

Si una fuente externa falla, el frontend mantiene render parcial sin placeholders de error.

## Pipeline en GitHub Actions

El workflow `.github/workflows/feeds.yml` ejecuta:

1. `npm run refresh:github`
2. `npm run refresh:linkedin`
3. `npm run stats:build`
4. `npm run blog:build`
5. `npm run feeds:build`

Y versiona los JSON generados en `data/` para que GitHub Pages sirva contenido estatico y confiable.

## Open Source Radar

- Portada: `index.html`; portfolio original: `about.html`; `radar.html` redirige a la portada. Datos generados: `data/radar.json` (no editar manualmente).
- `npm run refresh:radar` consulta GitHub y conserva el archivo anterior si una fuente falla; `npm run test:radar` valida la lógica sin red.
- Usa el workflow actual cada seis horas. El Top 10 general filtra por una lista conservadora de licencias aprobadas por OSI, antes de ordenar y limitar a diez. La primera captura con ese criterio no calcula movimientos; las siguientes comparan capturas con la misma política. Las descripciones en español se mantienen en `data/radar-descriptions.manual.json`; para nuevas entradas se muestra un texto de consulta al repositorio hasta que haya traducción.
- Las categorías, la lista personal Orca/Codex/DBX y la metodología están en `scripts/refresh-radar.mjs`. Los rankings son muestras, no listados exhaustivos.


### Open Source Radar Uruguay

- Uruguay es la solapa inicial de la portada (`?radar=uruguay` también funciona); Global en `?radar=global`; fuente generada independiente: `data/radar-uruguay.json`. El Global conserva su archivo y lógica.
- Descubrimiento acotado: hasta 25 usuarios y 15 organizaciones por consulta de ubicación Uruguay/Montevideo, ordenados por seguidores; se valida el campo público `location` (Uruguay explícito, Montevideo exacto o Montevideo/UY). Se incluye `maniat1k` por confirmación directa del responsable con idéntico criterio de ranking. No implica nacionalidad ni censo exhaustivo.
- Se consultan hasta 300 repositorios públicos recientes por cuenta, excluyendo forks, archivados y licencias que no cumplen la misma política que el Global; se ordenan por estrellas. Se guardan muestra, recortes, fecha y comparación independiente.
- `npm run test:radar:uruguay` y `npm run refresh:radar:uruguay`. Reutiliza el workflow de seis horas; si falla, conserva el último JSON válido sin interrumpir el Global ni los demás feeds.
