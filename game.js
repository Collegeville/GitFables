// GitFables: a daily puzzle about what git really does. Every wrong choice is a misunderstanding
// people really have. Built on FablesCore: this file supplies the settings, the renderer and the checker.

(function () {
  const LETTERS = ['A', 'B', 'C', 'D'];
  const SVG = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'onclick') node.addEventListener('click', v);
      else if (k === 'disabled') node.disabled = true;
      else node.setAttribute(k, v);
    }
    for (const c of children.flat()) if (c != null && c !== false) node.append(c);
    return node;
  }
  function svg(tag, attrs, text) {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text != null) node.textContent = text;
    return node;
  }

  // Draws a history laid out by tools/layout.js: commits in columns (oldest left) and lanes
  // (main on top), with branch tags under their commits. HEAD's tag is filled.
  const COL = 54;
  const R = 13;
  const TAG = 17;
  const tagText = (t) => (t.head && t.text !== 'HEAD' ? `HEAD → ${t.text}` : t.text);
  const tagWidth = (t) => tagText(t).length * 6.6 + 10;
  function graph(g, label) {
    const node = new Map(g.nodes.map((n) => [n.id, n]));
    const lanes = Math.max(...g.nodes.map((n) => n.y)) + 1;
    // Tags go under their commit; one that would overlap a neighbor's drops to the next row.
    const rowOf = new Map();
    const laneTags = Array(lanes).fill(0);
    const taken = [];
    for (const t of [...g.tags].sort((a, b) => node.get(a.at).x - node.get(b.at).x)) {
      const n = node.get(t.at);
      const lo = 28 + n.x * COL - tagWidth(t) / 2 - 3;
      const hi = lo + tagWidth(t) + 6;
      let row = 0;
      while (taken.some((o) => o.y === n.y && o.row === row && o.lo < hi && lo < o.hi)) row += 1;
      taken.push({ y: n.y, row, lo, hi });
      rowOf.set(t, row);
      laneTags[n.y] = Math.max(laneTags[n.y], row + 1);
    }
    const laneY = [];
    let y = 8 + R;
    for (let i = 0; i < lanes; i++) { laneY.push(y); y += 2 * R + 14 + laneTags[i] * TAG; }
    const cols = Math.max(...g.nodes.map((n) => n.x)) + 1;
    // The drawing's frame takes in every tag: a long one under the first or last commit would
    // otherwise run off the edge (issue #2: "origin/main" lost its "o").
    const left = Math.min(0, ...taken.map((t) => t.lo - 2));
    const right = Math.max(cols * COL + 40, ...taken.map((t) => t.hi + 2));
    const width = right - left;
    const height = y - 6;
    const pos = new Map(g.nodes.map((n) => [n.id, [28 + n.x * COL, laneY[n.y]]]));
    const root = svg('svg', { viewBox: `${left} 0 ${width} ${height}`, class: 'gf-svg', role: 'img', 'aria-label': label, style: `max-width:${width * 1.25}px` });
    for (const [p, c] of g.edges) {
      const [x1, y1] = pos.get(p);
      const [x2, y2] = pos.get(c);
      const d = y1 === y2 ? `M${x1} ${y1}L${x2} ${y2}` : `M${x1} ${y1}C${x1 + COL * 0.6} ${y1} ${x2 - COL * 0.6} ${y2} ${x2} ${y2}`;
      root.append(svg('path', { d, class: 'gf-edge' }));
    }
    for (const n of g.nodes) {
      const [cx, cy] = pos.get(n.id);
      root.append(svg('circle', { cx, cy, r: R, class: 'gf-commit' }), svg('text', { x: cx, y: cy + 4.5, class: 'gf-label' }, n.id));
      g.tags.filter((t) => t.at === n.id).forEach((t) => {
        const text = tagText(t);
        const w = tagWidth(t);
        const ty = cy + R + 4 + rowOf.get(t) * TAG;
        root.append(svg('rect', { x: cx - w / 2, y: ty, width: w, height: TAG - 3, rx: 4, class: t.head ? 'gf-tag gf-head' : 'gf-tag' }),
          svg('text', { x: cx, y: ty + 10.5, class: t.head ? 'gf-tagtext gf-headtext' : 'gf-tagtext' }, text));
      });
    }
    return root;
  }

  function render(puzzle, area, play) {
    const pictures = puzzle.pictures;
    area.append(
      el('figure', { class: 'gf-before' }, graph(puzzle.before, `The history now: ${puzzle.beforeText}`), el('figcaption', {}, 'The history now')),
      // A puzzle with no commands adds nothing (append would print "null").
      ...(puzzle.commands.length ? [el('pre', { class: 'gf-commands', 'aria-label': 'Commands' }, puzzle.commands.map((c) => `$ ${c}`).join('\n'))] : []),
      el('p', { class: 'gf-prompt' }, puzzle.prompt),
      el('ul', { class: pictures ? 'gf-options gf-pictures' : 'gf-options', 'aria-label': 'Four choices' }, puzzle.choices.map((text, i) => {
        const tried = play.answers.includes(i);
        const reveal = play.done && i === puzzle.answer;
        return el('li', {}, el('button', {
          type: 'button',
          class: ['gf-option', reveal && 'is-answer', tried && !reveal && 'tried'].filter(Boolean).join(' '),
          disabled: play.done || tried,
          'aria-label': `Choice ${LETTERS[i]}: ${text}${reveal ? ', the answer' : tried ? ', already tried' : ''}`,
          onclick: () => play.submit(i),
        }, el('span', { class: 'gf-letter', 'aria-hidden': 'true' }, LETTERS[i]),
        pictures ? el('span', { class: 'gf-pic', 'aria-hidden': 'true' }, graph(pictures[i], text)) : el('span', { class: 'gf-text' }, text)));
      })));
  }

  Fables.start({
    game: {
      id: 'gitfables',
      name: 'GitFables',
      tagline: 'What does git really do?',
      icon: 'icons/icon.svg',
      color: '#3f5f8a',
      colorDark: '#a9c4ea',
      year: 2026,
      maxAttempts: 2,
      url: 'https://collegeville.github.io/GitFables/',
      feedbackUrl: 'https://github.com/Collegeville/GitFables/issues/new?title=Puzzle%20{id}%20({serial})', // problem reports, from every puzzle
      version: window.GITFABLES_BANK.version, // stamped by the publish; none when opened from disk
      conceptLabels: {
        pointers: 'Commits and branches',
        merging: 'Merging',
        remote: 'Fetch, pull and push',
        rewriting: 'Rebase, amend and cherry-pick',
        undoing: 'Undoing and recovering',
        mixed: 'Mixed',
      },
      help: `
        <h2>How to play</h2>
        <p>Each day shows a small git history, drawn as a graph, and some commands. Which of four pictures shows the history afterwards? (A few puzzles ask a question in words instead.) One choice is right. Each of the others is exactly what a common misunderstanding predicts: that a branch is a copy of the files, that a rebase changes nothing, that deleting a branch deletes its commits.</p>
        <p>How to read a picture: circles are commits, with the oldest on the left; a line joins each commit to its parent. Labels under a commit are branches pointing at it; the filled label shows where HEAD is. A commit marked ′ (C′) is a copy of C that git made with a new parent.</p>
        <p>You get two tries. Afterwards you see what git did and why, which misunderstanding gave each wrong choice, the GitHub Desktop equivalent of the commands, and a one-line moral.</p>
        <p>Every answer was made by running the commands with real git.</p>
        <p>GitFables is part of the Fables family of games, which keep people sharp at the skills AI now does quickly, so they can still judge its work.</p>`,
      about: `
        <h2>Why these puzzles</h2>
        <p>GitFables is a daily puzzle about what git really does. Most git trouble comes from a picture in your head that doesn't match git's: branches as folders, merges as copies, deletes as deletes. Each puzzle tests that picture against git itself.</p>
        <h2>Why now</h2>
        <p>AI tools now write commands and resolve merges for you. Knowing what a command will do to your history is how you check them before you run them.</p>
        <h2>What you'll learn</h2>
        <ol>
          <li><strong>Pointers:</strong> a branch is a name for one commit, and committing moves only the branch you are on.</li>
          <li><strong>Merging:</strong> a fast-forward moves a pointer; a real merge makes a commit with two parents.</li>
          <li><strong>Remotes:</strong> fetch updates origin/main; pull is fetch plus merge.</li>
          <li><strong>Rewriting:</strong> rebase, amend and cherry-pick make new commits; they never edit old ones.</li>
          <li><strong>Undoing:</strong> revert adds a commit, reset moves a branch, and the reflog remembers.</li>
        </ol>`,
    },

    bank: window.GITFABLES_BANK,
    render,
    check(puzzle, answer) {
      return answer === puzzle.answer ? { correct: true, mark: 'hit' } : { correct: false, mark: 'miss' };
    },
  });
})();
