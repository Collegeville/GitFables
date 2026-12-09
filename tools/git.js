// Runs a puzzle's commands with real git, in a throwaway repository, and reads back the history.
//
// A run is a list of steps (below). Each commit's message is its label (A, B, C ...), and each
// commit adds its own file, so merges never conflict. After the run, the history is read from
// git itself: the branches, HEAD, and every commit reachable from them. A commit that git
// rewrote (by rebase, amend or cherry-pick) keeps its message but gets a new hash; it is labeled
// with a prime (C′). Nothing here decides an answer: git does.

'use strict';
const { execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');

const PRIMES = ['', '′', '″', '‴'];

// The steps, and how each is shown to the player.
const SHOW = {
  commit: (l) => `git commit -m "${l}"`,
  branch: (b) => `git branch ${b}`,
  switch: (b) => `git switch ${b}`,
  'switch-c': (b) => `git switch -c ${b}`,
  detach: (l) => `git checkout ${l}`,
  merge: (b) => `git merge ${b}`,
  'merge-noff': (b) => `git merge --no-ff ${b}`,
  rebase: (b) => `git rebase ${b}`,
  'reset-hard': (to) => `git reset --hard ${to}`,
  revert: (to) => `git revert ${to}`,
  'cherry-pick': (l) => `git cherry-pick ${l}`,
  amend: () => 'git commit --amend',
  'delete-branch': (b) => `git branch -D ${b}`,
  'delete-merged': (b) => `git branch -d ${b}`,
  stash: () => 'git stash',
  'stash-pop': () => 'git stash pop',
  edit: () => null, // a change to a file, not yet committed
  push: () => 'git push',
  fetch: () => 'git fetch',
  pull: () => 'git pull',
  'pull-rebase': () => 'git pull --rebase',
  'teammate-commit': () => null, // a teammate pushes a commit; shown in words
};
const show = (steps) => steps.map(([op, arg]) => SHOW[op](arg)).filter(Boolean);

function runner() {
  const dir = mkdtempSync(join(tmpdir(), 'gitfables-'));
  let tick = 0;
  const env = {
    PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, 'gitconfig'),
    GIT_AUTHOR_NAME: 'Fables', GIT_AUTHOR_EMAIL: 'fables@example.com', GIT_COMMITTER_NAME: 'Fables', GIT_COMMITTER_EMAIL: 'fables@example.com',
    GIT_EDITOR: 'true', GIT_MERGE_AUTOEDIT: 'no', LC_ALL: 'C',
  };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[init]\n\tdefaultBranch = main\n[advice]\n\tdetachedHead = false\n[pull]\n\trebase = false\n[core]\n\thooksPath = /dev/null\n');
  const git = (cwd, ...args) => {
    tick += 1;
    const date = `${1767225600 + tick * 60} +0000`; // fixed times, so a run gives the same hashes every time
    return execFileSync('git', args, { cwd, env: { ...env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  };
  const origin = join(dir, 'origin.git');
  const work = join(dir, 'work');
  const mate = join(dir, 'teammate');
  git(dir, 'init', '-q', work);
  let remote = false; // the shared repository is made only when a puzzle needs it
  const needRemote = () => {
    if (remote) return;
    git(dir, 'init', '-q', '--bare', origin);
    git(work, 'remote', 'add', 'origin', origin);
    remote = true;
  };
  const original = new Map(); // label -> hash of the commit first made with that label
  const hashOf = (label) => original.get(label);
  let mateReady = false;

  const commitIn = (cwd, label) => {
    writeFileSync(join(cwd, `${label}.txt`), `${label}\n`);
    git(cwd, 'add', `${label}.txt`);
    git(cwd, 'commit', '-q', '-m', label);
    original.set(label, git(cwd, 'rev-parse', 'HEAD'));
  };

  const ops = {
    commit: (l) => commitIn(work, l),
    branch: (b) => git(work, 'branch', b),
    switch: (b) => git(work, 'switch', '-q', b),
    'switch-c': (b) => git(work, 'switch', '-q', '-c', b),
    detach: (l) => git(work, 'switch', '-q', '--detach', hashOf(l)),
    merge: (b) => git(work, 'merge', '-q', '--no-edit', b),
    'merge-noff': (b) => git(work, 'merge', '-q', '--no-ff', '--no-edit', b),
    rebase: (b) => git(work, 'rebase', '-q', b),
    'reset-hard': (to) => git(work, 'reset', '-q', '--hard', hashOf(to) ?? to), // a label or HEAD~n
    revert: (to) => git(work, 'revert', '--no-edit', to),
    'cherry-pick': (l) => git(work, 'cherry-pick', hashOf(l)),
    amend: () => { writeFileSync(join(work, 'amended.txt'), 'fix\n'); git(work, 'add', '-A'); git(work, 'commit', '-q', '--amend', '--no-edit'); },
    'delete-branch': (b) => git(work, 'branch', '-q', '-D', b),
    'delete-merged': (b) => git(work, 'branch', '-q', '-d', b),
    edit: () => writeFileSync(join(work, 'notes.txt'), 'work in progress\n'),
    stash: () => { git(work, 'add', '-A'); git(work, 'stash', '-q'); },
    'stash-pop': () => git(work, 'stash', 'pop', '-q'),
    push: () => { needRemote(); git(work, 'push', '-q', '-u', 'origin', 'HEAD'); },
    fetch: () => git(work, 'fetch', '-q'),
    pull: () => git(work, 'pull', '-q', '--no-rebase', '--no-edit'),
    'pull-rebase': () => git(work, 'pull', '-q', '--rebase'),
    'teammate-commit': (l) => {
      needRemote();
      if (!mateReady) { git(dir, 'clone', '-q', origin, mate); mateReady = true; } else git(mate, 'pull', '-q');
      commitIn(mate, l);
      git(mate, 'push', '-q', 'origin', 'HEAD');
    },
  };

  return {
    run(steps) { for (const [op, arg] of steps) ops[op](arg); return this; },
    hashOf,
    // The history as git has it: branches, remote branches, HEAD, and the reachable commits.
    state() {
      const refs = {};
      for (const line of git(work, 'for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads', 'refs/remotes').split('\n').filter(Boolean)) {
        const [name, hash] = line.split(' ');
        if (name.endsWith('/HEAD')) continue;
        refs[name.replace(/^refs\/(heads|remotes)\//, '')] = hash;
      }
      const branch = (() => { try { return git(work, 'symbolic-ref', '-q', '--short', 'HEAD'); } catch { return null; } })();
      const headHash = git(work, 'rev-parse', 'HEAD');
      const log = git(work, 'log', '--branches', '--remotes', 'HEAD', '--format=%H %P%x09%s').split('\n').filter(Boolean);
      const label = new Map();
      const rewrites = new Map();
      // Oldest first, so a first rewrite gets ′ and a second ″.
      for (const line of log.reverse()) {
        const [ids, subject] = line.split('\t');
        const [hash] = ids.split(' ');
        let base = subject;
        if (/^Merge /.test(subject)) base = 'M';
        else if (/^Revert "/.test(subject)) base = `R`;
        const known = original.get(base);
        if (base === 'M' || base === 'R') {
          const n = (rewrites.get(base) ?? 0) + 1; // a second merge is M2
          rewrites.set(base, n);
          label.set(hash, n > 1 ? `${base}${n}` : base);
        } else if (known && known !== hash) {
          const n = (rewrites.get(base) ?? 0) + 1;
          rewrites.set(base, n);
          label.set(hash, base + PRIMES[n]);
        } else label.set(hash, base);
      }
      const commits = log.map((line) => {
        const [ids] = line.split('\t');
        const [hash, ...parents] = ids.split(' ').filter(Boolean);
        return { id: label.get(hash), parents: parents.map((p) => label.get(p)) };
      });
      return {
        commits,
        refs: Object.fromEntries(Object.entries(refs).map(([n, h]) => [n, label.get(h)])),
        head: branch ? { branch } : { detached: label.get(headHash) },
      };
    },
    // Ask git a question in the work repository.
    ask: (...args) => git(work, ...args),
    close() { rmSync(dir, { recursive: true, force: true }); },
  };
}

// Runs steps and returns the state, cleaning up after itself.
function replay(steps, query) {
  const r = runner();
  try {
    r.run(steps);
    const state = r.state();
    return query ? { state, answer: query(r) } : { state };
  } finally {
    r.close();
  }
}

// A canonical string for a history, so two pictures can be compared.
function key(s) {
  const commits = [...s.commits].map((c) => `${c.id}<${c.parents.join(',')}`).sort();
  const refs = Object.entries(s.refs).map(([n, l]) => `${n}=${l}`).sort();
  return `${commits.join(' ')} | ${refs.join(' ')} | ${s.head.branch ? `HEAD->${s.head.branch}` : `HEAD=${s.head.detached}`}`;
}

module.exports = { replay, runner, key, show, SHOW };
