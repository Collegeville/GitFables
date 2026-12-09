// The GitFables checker. Nothing in a puzzle is trusted until it passes here.
//
// For each draw from a template:
// 1. Real git runs the setup, and the history is read back: the "before" picture. Git then runs
//    the puzzle's commands: whatever it produces is the right answer.
// 2. Each misunderstanding becomes a picture: by running the commands someone with that idea
//    would think they ran (real git again), or by changing git's own picture the way the idea
//    predicts. A wrong picture identical to the right one, or to another wrong one, is not used,
//    and neither is a picture that points at a commit it does not show.
// 3. For text questions, git is asked directly, and the right text must agree with what it says.
// 4. No two puzzles in a run may be alike. Across the bank the right answer is first, second,
//    third and last about equally often.
// A draw that fails is drawn again with the next seed; the reasons are counted.

'use strict';
const { TEMPLATES } = require('./templates.js');
const { runner, replay, key, show } = require('./git.js');
const { layout, describe } = require('./layout.js');

const ATTEMPTS = 60;
const LETTERS = ['A', 'B', 'C', 'D'];

// GitHub Desktop's name for a command, where it has one.
const DESKTOP = {
  commit: 'git commit is the Commit button under your changes',
  'switch-c': 'git switch -c is Branch > New branch',
  switch: 'git switch is choosing the branch from the Current branch menu',
  merge: 'git merge is Branch > Merge into current branch',
  rebase: 'git rebase is Branch > Rebase current branch',
  fetch: 'git fetch is Fetch origin',
  pull: 'git pull is Fetch origin, then Pull origin',
  push: 'git push is Push origin',
  revert: 'git revert is History, right-click the commit, Revert changes in commit',
  'cherry-pick': 'git cherry-pick is History, right-click the commit, Cherry-pick commit',
  amend: 'git commit --amend is History, right-click the last commit, Amend commit',
  'delete-branch': 'deleting a branch is Branch > Delete',
  'delete-merged': 'deleting a branch is Branch > Delete',
  stash: 'git stash is Branch > Stash all changes',
};
function desktop(steps) {
  const said = [...new Set(steps.map(([op]) => DESKTOP[op]).filter(Boolean))];
  return said.length ? `In GitHub Desktop, ${said.join('; ')}.` : null;
}

// Seeded random numbers (mulberry32 over a string hash), as in FablesCore's example.
function rng(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const shuffle = (arr) => { const c = [...arr]; for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } return c; };
  return { next, int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick: (arr) => arr[Math.floor(next() * arr.length)], shuffle };
}

// A picture must be a real history: every ref, HEAD and parent names a commit it shows.
function whole(s) {
  const ids = new Set(s.commits.map((c) => c.id));
  return ids.size === s.commits.length
    && s.commits.every((c) => c.parents.every((p) => ids.has(p)))
    && Object.values(s.refs).every((l) => ids.has(l))
    && (s.head.branch ? s.head.branch in s.refs : ids.has(s.head.detached));
}

// Runs git for one draw: the before and after pictures, and git's answer to a text question.
function gitRun(t, g) {
  const run = runner();
  try {
    run.run(t.setup(g));
    const before = run.state();
    run.run(t.action(g));
    const right = run.state();
    const facts = t.query ? t.query(run, g) : null;
    return { before, right, facts };
  } finally {
    run.close();
  }
}

// Checks one draw. Returns { puzzle } or { reason }.
function evaluate(t, g, r, used = [0, 0, 0, 0]) {
  let ran;
  try { ran = gitRun(t, g); } catch (e) { return { reason: 'git refused the commands' }; }
  const { before, right, facts } = ran;
  let options;
  if (t.kind === 'text') {
    if (!t.check(g, facts)) return { reason: 'git disagrees with the right answer' };
    const answerText = t.right(g, facts);
    const wrongs = t.wrongs.map((w) => ({ why: w.why, text: w.text(g, facts) })).filter((w) => w.text && w.text !== answerText);
    const distinct = [...new Map(wrongs.map((w) => [w.text, w])).values()];
    if (distinct.length < 3) return { reason: 'fewer than three different wrong choices' };
    options = [{ right: true, text: answerText }, ...r.shuffle(distinct).slice(0, 3)];
  } else {
    const seen = new Map([[key(right), true]]);
    const wrongs = [];
    for (const w of t.wrongs) {
      let s = null;
      if (w.steps) {
        const steps = w.steps(g);
        if (steps) { try { s = replay([...t.setup(g), ...steps]).state; } catch { s = null; } }
      } else s = w.change(g, right, before);
      if (!s || !whole(s)) continue;
      const k = key(s);
      if (seen.has(k)) continue;
      seen.set(k, true);
      wrongs.push({ why: w.why, state: s });
    }
    if (wrongs.length < 3) return { reason: 'fewer than three different wrong pictures' };
    options = [{ right: true, state: right }, ...r.shuffle(wrongs).slice(0, 3)];
  }

  // The right answer goes in the place used least so far (ties at random); the wrong ones fill the rest.
  const fewest = Math.min(...used);
  const least = [0, 1, 2, 3].filter((p) => used[p] === fewest);
  const place = least[r.int(0, least.length - 1)];
  const wrong = options.slice(1);
  const ordered = [...wrong.slice(0, place), options[0], ...wrong.slice(place)];

  const commands = show(t.action(g));
  const explanation = [
    t.explain(g),
    ...ordered.map((o, i) => (o.right ? null : `Choice ${LETTERS[i]} comes from ${o.why}.`)),
    desktop(t.action(g)),
  ].filter(Boolean).join(' ');
  const graph = t.kind === 'graph';
  return {
    puzzle: {
      template: t.key, concept: t.concept, level: t.level, title: t.title, kind: t.kind,
      prompt: t.prompt(g), commands, before: layout(before), beforeText: describe(before),
      choices: ordered.map((o) => (graph ? describe(o.state) : o.text)),
      ...(graph ? { pictures: ordered.map((o) => layout(o.state)) } : {}),
      answer: place, explanation, moral: t.moral, steps: t.steps,
      size: before.commits.length,
    },
  };
}

function make(seed, slot, seen, rejected, used) {
  const t = TEMPLATES.find((x) => x.key === slot.template);
  if (!t) throw new Error(`No template ${slot.template}`);
  const no = (why) => { rejected[t.key] ??= {}; rejected[t.key][why] = (rejected[t.key][why] ?? 0) + 1; };
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const r = rng(`${seed}:${slot.label}:${attempt}`);
    const g = t.draw(r);
    const print = JSON.stringify([t.prompt(g), t.setup(g), t.action(g)]);
    if (seen.has(print)) { no('same as an earlier puzzle'); continue; }
    const { puzzle, reason } = evaluate(t, g, r, used);
    if (!puzzle) { no(reason); continue; }
    seen.add(print);
    used[puzzle.answer] += 1;
    return { ...puzzle, seed: `${slot.label}:${attempt}` };
  }
  throw new Error(`Template ${t.key} found no good draw for ${slot.label} in ${ATTEMPTS} tries: ${JSON.stringify(rejected[t.key])}`);
}

// Makes every slot in order: { puzzles, rejected }.
function check(seed, slots) {
  const seen = new Set();
  const rejected = {};
  const used = [0, 0, 0, 0];
  return { puzzles: slots.map((s) => make(seed, s, seen, rejected, used)), rejected };
}

module.exports = { check, evaluate, gitRun, whole, rng, desktop, ATTEMPTS };
