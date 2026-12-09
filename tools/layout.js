// Lays out a history for drawing: each commit gets a column (oldest on the left) and a lane
// (main on top). The game only paints what this file decides, so every picture of the same
// history looks the same.

'use strict';

// Refs in lane order: main first, then origin/main, then the rest by name.
function refOrder(refs) {
  const rank = (n) => (n === 'main' ? 0 : n === 'origin/main' ? 1 : 2);
  return Object.keys(refs).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

function layout(state) {
  const byId = new Map(state.commits.map((c) => [c.id, c]));
  // Columns: a topological order, parents first; ties by label so the order is stable.
  const placed = new Map();
  const order = [];
  const ready = () => state.commits.filter((c) => !placed.has(c.id) && c.parents.every((p) => placed.has(p) || !byId.has(p)));
  while (order.length < state.commits.length) {
    const next = ready().sort((a, b) => a.id.localeCompare(b.id))[0];
    placed.set(next.id, order.length);
    order.push(next);
  }
  // Lanes: each ref in turn claims the commits on its first-parent line that are not yet claimed.
  const lane = new Map();
  let lanes = 0;
  const claim = (start) => {
    let id = start;
    let used = false;
    while (id && byId.has(id) && !lane.has(id)) {
      lane.set(id, lanes);
      used = true;
      id = byId.get(id).parents[0];
    }
    if (used) lanes += 1;
  };
  for (const name of refOrder(state.refs)) claim(state.refs[name]);
  if (state.head.detached) claim(state.head.detached);
  // Commits reached only through a merge's second parent, or by nothing at all.
  for (const c of [...order].reverse()) {
    for (const p of c.parents.slice(1)) claim(p);
    if (!lane.has(c.id)) claim(c.id);
  }
  const tags = refOrder(state.refs).map((name) => ({ text: name, at: state.refs[name], head: state.head.branch === name }));
  if (state.head.detached) tags.push({ text: 'HEAD', at: state.head.detached, head: true });
  return {
    nodes: order.map((c) => ({ id: c.id, x: placed.get(c.id), y: lane.get(c.id) })),
    edges: order.flatMap((c) => c.parents.filter((p) => byId.has(p)).map((p) => [p, c.id])),
    tags,
  };
}

// The same history in words, for screen readers and the review page.
function describe(state) {
  const parents = state.commits.map((c) => (c.parents.length ? `${c.id} after ${c.parents.join(' and ')}` : `${c.id} first`));
  const refs = refOrder(state.refs).map((n) => `${n} at ${state.refs[n]}`);
  const head = state.head.branch ? `HEAD on ${state.head.branch}` : `HEAD detached at ${state.head.detached}`;
  return `${parents.join(', ')}; ${refs.join(', ')}; ${head}`;
}

module.exports = { layout, describe };
