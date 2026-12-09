'use strict';
// Every answer is made by running the commands with real git. These tests rebuild the bank (so git
// runs every puzzle again, about two minutes) and confirm the committed file matches; then they
// check the bank's shape, the first-edition pin, the checker itself and the published-site build.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const Fables = require('../fables-core/fables.js');
const { build, TEMPLATES, LAUNCH_DAY, REPEAT_AFTER_WEEKS } = require('../tools/build-bank.js');
const { TEMPLATES: FULL } = require('../tools/templates.js');
const { evaluate, whole, rng } = require('../tools/check.js');
const { replay, key } = require('../tools/git.js');
const { buildSite, loadBank } = require('../tools/build-site.js');

const LETTERS = ['A', 'B', 'C', 'D'];
// A version is metadata, not content: pins of published puzzles leave it out.
const unversioned = (list) => list.map(({ puzzleVersion, ...p }) => p);
const committed = loadBank();
const all = [...committed.daily, ...committed.unlimited];

test('the committed bank is exactly what the builder makes, every answer run through git again', { timeout: 600000 }, () => {
  assert.deepEqual(committed, JSON.parse(JSON.stringify(build().bank)));
});

test('the bank passes the core checks: launch week from Wednesday, 13 full weeks, the two days before launch held for later weeks, and at least 100 Unlimited', () => {
  assert.deepEqual(Fables.validateBank(committed), { ok: true, errors: [] });
  assert.equal(committed.daily[0].date, LAUNCH_DAY);
  assert.equal(committed.daily.length, 5 + 91 + 2, 'Wednesday to Sunday, then 13 weeks, then the held Monday and Tuesday');
  assert.equal(Fables.weekday(committed.daily[5].date), 1, 'the full weeks start on a Monday');
  committed.daily.slice(0, 96).forEach((p, i) => assert.equal(p.date, Fables.addDays(LAUNCH_DAY, i), `${p.id} date`));
  committed.daily.slice(96).forEach((p) => assert.ok([1, 2].includes(Fables.weekday(p.date)), `${p.id} keeps its Monday or Tuesday`));
  assert.ok(committed.unlimited.length >= 100);
});

// The first edition is published: players have records, streaks and links against it. Extending
// the bank must leave every one of those puzzles exactly as it was, IDs and serials included.
test('extending the bank never changes a puzzle that already exists', () => {
  const v1 = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'bank-v1.json'), 'utf8'));
  assert.deepEqual(unversioned(committed.daily.slice(0, v1.daily.length)), v1.daily);
  assert.deepEqual(unversioned(committed.unlimited.slice(0, v1.unlimited.length)), v1.unlimited);
});

test('every puzzle has a drawn history, four different choices, and an explanation that names the misunderstanding behind each wrong one', () => {
  for (const p of all) {
    assert.ok(p.title && p.prompt && p.moral && p.explanation && p.beforeText, `${p.id} is missing text`);
    assert.ok(p.before.nodes.length >= 1 && Array.isArray(p.commands), `${p.id} has no history`);
    assert.equal(p.choices.length, 4, p.id);
    assert.equal(new Set(p.choices).size, 4, `${p.id} has two choices alike`);
    if (p.kind === 'graph') assert.equal(p.pictures.length, 4, `${p.id} pictures`);
    assert.ok(Number.isInteger(p.answer) && p.answer >= 0 && p.answer < 4, `${p.id} answer out of range`);
    LETTERS.forEach((l, i) => {
      if (i !== p.answer) assert.ok(p.explanation.includes(`Choice ${l} comes from `), `${p.id} doesn't say what gives choice ${l}`);
    });
    for (const t of p.before.tags) assert.ok(p.before.nodes.some((n) => n.id === t.at), `${p.id}: a tag points at no commit`);
  }
});

test('the GitHub Desktop step is named wherever it exists', () => {
  for (const p of all) {
    if (p.commands.some((c) => /^git (merge|rebase|pull|fetch|revert|cherry-pick|stash)\b/.test(c))) assert.match(p.explanation, /In GitHub Desktop, /, p.id);
  }
});

test('the right answer is first, second, third and last about equally often', () => {
  const counts = [0, 0, 0, 0];
  for (const p of all) counts[p.answer] += 1;
  for (const c of counts) assert.ok(c >= all.length / 5, `answer places ${counts}`);
});

test(`a template comes back in the daily track only after ${REPEAT_AFTER_WEEKS} weeks, no two puzzles are alike, and every concept appears`, () => {
  const lastWeek = new Map();
  committed.daily.forEach((p) => {
    const week = Math.floor((Fables.dayNumber(p.date) - Fables.dayNumber('2026-12-07')) / 7); // weeks from the launch week's Monday
    if (!p.capstone && lastWeek.has(p.template)) assert.ok(week - lastWeek.get(p.template) > REPEAT_AFTER_WEEKS, `${p.id}: ${p.template} repeats too soon`);
    lastWeek.set(p.template, week);
  });
  const prints = all.map((p) => JSON.stringify([p.prompt, p.beforeText, p.commands]));
  assert.equal(new Set(prints).size, prints.length, 'two puzzles are alike');
  for (const c of ['pointers', 'merging', 'remote', 'rewriting', 'undoing']) {
    assert.ok(committed.daily.some((p) => p.concept === c), `no daily ${c} puzzle`);
    for (const level of [1, 2, 3]) {
      if (TEMPLATES.some((t) => t.concept === c && t.level === level)) assert.ok(committed.unlimited.some((p) => p.concept === c && p.level === level), `no Unlimited ${c} at level ${level}`);
    }
  }
  assert.ok(committed.daily.filter((p) => p.capstone).every((p) => p.concept === 'mixed'), 'Sunday capstones mix ideas');
});

// Git itself, on the classic cases the puzzles teach.
test('git behaves as the puzzles say', () => {
  const base = [['commit', 'A'], ['commit', 'B'], ['switch-c', 'f'], ['commit', 'C'], ['switch', 'main']];
  assert.equal(key(replay([...base, ['merge', 'f']]).state), 'A< B<A C<B | f=C main=C | HEAD->main', 'fast-forward');
  assert.equal(key(replay([...base, ['commit', 'D'], ['merge', 'f']]).state), 'A< B<A C<B D<B M<D,C | f=C main=M | HEAD->main', 'merge commit');
  assert.equal(key(replay([...base, ['commit', 'D'], ['switch', 'f'], ['rebase', 'main']]).state), 'A< B<A C′<D D<B | f=C′ main=D | HEAD->f', 'rebase copies');
  assert.equal(key(replay([...base, ['delete-branch', 'f']]).state), 'A< B<A | main=B | HEAD->main', 'deleted branch: its commit is unreachable');
  assert.equal(key(replay([['commit', 'A'], ['commit', 'B'], ['revert', 'HEAD']]).state), 'A< B<A R<B | main=R | HEAD->main', 'revert adds');
});

// The checker must catch bad templates: feed it planted errors.
test('the checker rejects a wrong picture that is really right, a broken picture, and a text answer git disagrees with', () => {
  const t = FULL.find((x) => x.key === 'commit-moves');
  const g = { base: ['A', 'B'], other: null, x: 'C' };
  assert.ok(evaluate(t, g, rng('p')).puzzle, 'the real template passes');
  const sneaky = { ...t, wrongs: [...t.wrongs.slice(0, 2), { why: 'x', change: (gg, right) => right }] };
  assert.equal(evaluate(sneaky, g, rng('p')).reason, 'fewer than three different wrong pictures');
  assert.equal(whole({ commits: [{ id: 'A', parents: [] }], refs: { main: 'B' }, head: { branch: 'main' } }), false);
  const c = FULL.find((x) => x.key === 'contains');
  const cg = { base: ['A'], name: 'f', xs: ['B'], ys: ['C'] };
  assert.ok(evaluate(c, cg, rng('p')).puzzle);
  assert.equal(evaluate({ ...c, check: () => false }, cg, rng('p')).reason, 'git disagrees with the right answer');
});

test('the published site holds only daily puzzles through today', () => {
  const out = mkdtempSync(join(tmpdir(), 'gitfables-'));
  try {
    const tenth = Fables.addDays(committed.firstDay, 9);
    const r = buildSite(tenth, out);
    assert.equal(r.daily, 10);
    const sandbox = {};
    new Function('window', readFileSync(join(out, 'puzzles', 'bank.js'), 'utf8'))(sandbox);
    assert.equal(sandbox.GITFABLES_BANK.daily.at(-1).date, tenth);
    assert.equal(sandbox.GITFABLES_BANK.unlimited.length, committed.unlimited.length);
    assert.ok(readFileSync(join(out, 'index.html'), 'utf8').includes('GitFables'));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('the vendored core matches its VERSION', () => {
  assert.equal(Fables.VERSION, readFileSync(join(__dirname, '..', 'fables-core', 'VERSION'), 'utf8').trim());
});
