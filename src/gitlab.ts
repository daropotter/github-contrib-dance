import type { Calendar, Tile, TileElement } from './calendar';

/**
 * Everything that depends on GitLab's markup lives here (checked 2026-12-25). There are two calendars:
 *
 * Vue grid, GitLab 19.7+ and gitlab.com:
 *   div.contrib-calendar-root > div.contrib-calendar-wrapper[overflow-x:auto] > div.contrib-calendar[aria-busy]
 *   button.user-contribution-graph-cell.user-contribution-graph-cell-{level} id="calendar-cell-{week}-{row}"
 *     aria-label="2 contributions on Saturday, January 10, 2026"  (translated)
 *   legend: span.contrib-legend-cell; the activity feed follows inside the same root
 *
 * d3 SVG, the default up to GitLab 19.6:
 *   div.calendar > div.js-contrib-calendar[overflow-x:auto] > svg.contrib-calendar > g (one per week)
 *   rect.user-contrib-cell[data-level] title="2 contributions<br /><span …>Saturday Jan 10, 2026</span>"
 *   legend: rect.contrib-legend
 */
export const GITLAB_ROOT_SELECTOR = '.contrib-calendar-root, .calendar:has(svg.contrib-calendar)';

/** GitLab's levels are fixed: 1-9, 10-19, 20-29 and 30+ contributions, i.e. quarters of 40 on every profile. */
const R0 = 40;
const LEVEL_MIN = [0, 1, 10, 20, 30, Infinity];
const CELL_ID_RE = /^calendar-cell-(\d+)-(\d+)$/;
const CELL_LEVEL_RE = /\buser-contribution-graph-cell-([0-4])\b/;

interface RawTile extends Omit<Tile, 'count'> { label: string }

const levelOfClass = (el: Element) => Number(CELL_LEVEL_RE.exec(el.getAttribute('class') ?? '')?.[1] ?? 0);

/**
 * Labels are translated, so the count is found by position rather than by wording: it is the first number, or the
 * last one in languages that put the date first. Only a position that agrees with every tile's level is accepted.
 */
export function parseCounts(tiles: { label: string; level: number }[]): number[] | null {
  const numbers = tiles.map(t => (t.label.match(/\d+/g) ?? []).map(Number));
  for (const at of [0, -1]) {
    const counts = tiles.map((t, i) => (t.level ? numbers[i]!.at(at) ?? NaN : 0));
    if (counts.every((c, i) => c >= LEVEL_MIN[tiles[i]!.level]! && c < LEVEL_MIN[tiles[i]!.level + 1]!)) return counts;
  }
  return null;
}

export function parseGitLabCalendar(root: HTMLElement): Calendar | null {
  const svg = root.querySelector<SVGSVGElement>('svg.contrib-calendar');
  return svg ? parseSvg(root, svg) : parseGrid(root);
}

function parseGrid(root: HTMLElement): Calendar | null {
  const table = root.querySelector<HTMLElement>('.contrib-calendar');
  // While the counts load, the grid is a placeholder in which every day is empty.
  if (!table || table.getAttribute('aria-busy') === 'true') return null;
  const raw: RawTile[] = [];
  table.querySelectorAll<HTMLElement>('button.user-contribution-graph-cell').forEach(el => {
    const id = CELL_ID_RE.exec(el.id);
    if (!id) return;
    raw.push({ el, date: el.id, w: Number(id[1]), d: Number(id[2]), level: levelOfClass(el), label: el.getAttribute('aria-label') ?? '' });
  });
  const legend = Array.from(root.querySelectorAll<HTMLElement>('.contrib-legend-cell')).map(el => ({ el, level: levelOfClass(el) }));
  const last = raw[raw.length - 1]?.el;
  return build(root, table, raw, legend, {
    contentWidth: () => (last ? last.getBoundingClientRect().right - table.getBoundingClientRect().left : 0),
    stage: [table.parentElement, root.querySelector<HTMLElement>('.contrib-legend-wrapper')].filter(el => el !== null),
    probe: level => {
      const el = document.createElement('span');
      el.className = `user-contribution-graph-cell-${level}`;
      return { el, read: () => getComputedStyle(el).backgroundColor };
    },
  });
}

function parseSvg(root: HTMLElement, svg: SVGSVGElement): Calendar | null {
  const raw: RawTile[] = [];
  const weeks = Array.from(svg.querySelectorAll(':scope > g')).filter(g => g.querySelector('.user-contrib-cell:not(.contrib-legend)'));
  weeks.forEach((g, w) => g.querySelectorAll<SVGRectElement>('rect.user-contrib-cell').forEach(el => {
    // Rows are 2px apart. A hovered tile's title moves to data-original-title.
    const d = Math.round(Number(el.getAttribute('y')) / (Number(el.getAttribute('height')) + 2));
    const label = (el.getAttribute('title') || el.getAttribute('data-original-title') || '').split('<')[0]!;
    raw.push({ el, date: `calendar-cell-${w}-${d}`, w, d, level: Number(el.dataset.level) || 0, label });
  }));
  const legend = Array.from(root.querySelectorAll<SVGRectElement>('rect.contrib-legend')).map(el => ({ el, level: Number(el.dataset.level) || 0 }));
  return build(root, svg, raw, legend, {
    contentWidth: () => svg.getBoundingClientRect().width,
    probe: level => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('class', 'user-contrib-cell');
      rect.dataset.level = String(level);
      el.append(rect);
      return { el, read: () => getComputedStyle(rect).fill };
    },
  });
}

interface Variant {
  contentWidth: () => number;
  stage?: HTMLElement[];
  /** An element GitLab's own stylesheet paints in the given level's color. */
  probe: (level: number) => { el: HTMLElement | SVGElement; read: () => string };
}

function build(root: HTMLElement, table: TileElement, raw: RawTile[], legend: Calendar['legend'], v: Variant): Calendar | null {
  if (!raw.length) return null;
  const counts = parseCounts(raw);
  const tiles: Tile[] = raw.map(({ label: _, ...t }, i) => ({ ...t, count: counts ? counts[i]! : t.level }));
  const active = tiles.filter(t => t.count > 0);

  // Older versions have no CSS variables for the levels, so the colors are read from probes painted by GitLab's CSS.
  let colors: string[] = [];
  const refreshColors = () => {
    colors = [0, 1, 2, 3, 4].map(level => {
      const { el, read } = v.probe(level);
      el.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
      root.appendChild(el);
      const color = read();
      el.remove();
      return color;
    });
  };
  refreshColors();

  return {
    site: 'GitLab',
    root,
    table,
    scroller: table.parentElement,
    contentWidth: v.contentWidth,
    stage: v.stage,
    tiles,
    weeks: Math.max(...tiles.map(t => t.w)) + 1,
    legend,
    r0: counts ? R0 : 4,
    maxDay: active.reduce((m, t) => Math.max(m, t.count), 0),
    activeDays: active.length,
    total: tiles.reduce((s, t) => s + t.count, 0),
    countsParsed: counts !== null,
    levelColor: level => colors[level]!,
    refreshColors,
  };
}
