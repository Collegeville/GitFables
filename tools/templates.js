// The GitFables puzzle templates.
//
// A template draws a small history (setup) and the commands the player sees (action). Git runs
// both; what git produces is the right answer. Each wrong choice is a named misunderstanding:
// either the commands someone with that idea would think they had run (`steps`, run with real
// git too), or the picture that idea predicts (`change`, made from git's own before and after
// pictures). Text puzzles ask git a question instead (`query`), and their right answer is
// checked against what git says.
//
// Every `why` finishes the sentence "This choice comes from ...".

'use strict';

const NAMES = ['feature', 'fix', 'docs', 'login', 'search', 'cleanup', 'layout', 'tests', 'export', 'theme'];

// Commit labels, in order: A, B, C ...
function labels() {
  let i = 0;
  return () => String.fromCharCode(65 + i++);
}
const commits = (L, n) => Array.from({ length: n }, () => L());
const commitSteps = (ls) => ls.map((l) => ['commit', l]);

// Changes to a picture, for the misunderstandings git cannot act out.
const clone = (s) => JSON.parse(JSON.stringify(s));
function change(s, f) { const c = clone(s); f(c); return c; }
const drop = (s, ids) => { s.commits = s.commits.filter((c) => !ids.includes(c.id)); };
const add = (s, id, parents) => { s.commits.push({ id, parents }); };
const setParents = (s, id, parents) => { s.commits.find((c) => c.id === id).parents = parents; };

const plural = (n, one, many) => (n === 1 ? one : many);
const list = (ls) => (ls.length === 1 ? ls[0] : `${ls.slice(0, -1).join(', ')} and ${ls.at(-1)}`);

const TEMPLATES = [
  // ------------------------------------------------------------------ level 1: commits and branches are pointers
  {
    key: 'commit-moves', concept: 'pointers', level: 1, title: 'A new commit', steps: 1, kind: 'graph',
    draw(r) {
      const L = labels();
      const base = commits(L, r.int(2, 4));
      const other = r.next() < 0.5 ? { name: r.pick(NAMES), at: base[r.int(0, base.length - 2)] } : null;
      return { base, other, x: L() };
    },
    setup: (g) => [...commitSteps(g.base.slice(0, g.other ? g.base.indexOf(g.other.at) + 1 : g.base.length)),
      ...(g.other ? [['branch', g.other.name], ...commitSteps(g.base.slice(g.base.indexOf(g.other.at) + 1))] : [])],
    action: (g) => [['commit', g.x]],
    prompt: () => 'You are on main. Which picture shows the history after this commit?',
    wrongs: [
      { why: 'thinking a commit leaves the branch where it was', change: (g, right) => change(right, (s) => { s.refs.main = g.base.at(-1); }) },
      { why: 'thinking a new commit replaces the last one', change: (g, right) => change(right, (s) => { drop(s, [g.base.at(-1)]); setParents(s, g.x, g.base.length > 1 ? [g.base.at(-2)] : []); if (s.refs[g.other?.name] === g.base.at(-1)) s.refs[g.other.name] = g.x; }) },
      { why: 'thinking every branch moves forward with a commit', change: (g, right) => (g.other ? change(right, (s) => { s.refs[g.other.name] = g.x; }) : null) },
      { why: 'thinking HEAD stays on the old commit', change: (g, right) => change(right, (s) => { s.head = { detached: g.base.at(-1) }; }) },
    ],
    explain: (g) => `A branch is a pointer to one commit. Committing on main makes ${g.x}, whose parent is ${g.base.at(-1)}, and moves main (and HEAD with it) forward to ${g.x}.${g.other ? ` ${g.other.name} is a different pointer, so it stays at ${g.other.at}.` : ''}`,
    moral: 'A commit moves the current branch forward, and only that branch.',
  },
  {
    key: 'branch-no-switch', concept: 'pointers', level: 1, title: 'Branch, then commit', steps: 2, kind: 'graph',
    draw(r) { const L = labels(); return { base: commits(L, r.int(2, 3)), name: r.pick(NAMES), x: L() }; },
    setup: (g) => commitSteps(g.base),
    action: (g) => [['branch', g.name], ['commit', g.x]],
    prompt: (g) => `You are on main. Which picture shows the history after these two commands?`,
    wrongs: [
      { why: `thinking git branch also switches to the new branch`, steps: (g) => [['switch-c', g.name], ['commit', g.x]] },
      { why: 'thinking a new branch moves along with main', change: (g, right) => change(right, (s) => { s.refs[g.name] = g.x; }) },
      { why: 'thinking a branch is a copy of the files', change: (g, right) => change(right, (s) => {
        g.base.forEach((l, i) => add(s, `${l}′`, i ? [`${g.base[i - 1]}′`] : []));
        s.refs[g.name] = `${g.base.at(-1)}′`;
      }) },
    ],
    explain: (g) => `git branch ${g.name} makes a new pointer at ${g.base.at(-1)}, the commit you are on, and copies nothing. It does not switch to it: HEAD stays on main, so the commit ${g.x} moves main and leaves ${g.name} behind.`,
    moral: 'A branch is a name for a commit, not a copy of the files.',
  },
  {
    key: 'switch-c', concept: 'pointers', level: 1, title: 'A new branch to work on', steps: 2, kind: 'graph',
    draw(r) { const L = labels(); const base = commits(L, r.int(1, 3)); return { base, name: r.pick(NAMES), xs: commits(L, r.int(1, 2)) }; },
    setup: (g) => commitSteps(g.base),
    action: (g) => [['switch-c', g.name], ...commitSteps(g.xs)],
    prompt: () => 'You are on main. Which picture shows the history after these commands?',
    wrongs: [
      { why: 'thinking main moves with the new commits', change: (g, right) => change(right, (s) => { s.refs.main = g.xs.at(-1); }) },
      { why: 'thinking the commits go on main until you push the branch', steps: (g) => [['branch', g.name], ...commitSteps(g.xs)] },
      { why: 'thinking HEAD stays on main', change: (g, right) => change(right, (s) => { s.head = { branch: 'main' }; }) },
      { why: 'thinking a branch is a copy of the files', change: (g, right) => change(right, (s) => {
        g.base.forEach((l, i) => add(s, `${l}′`, i ? [`${g.base[i - 1]}′`] : []));
        setParents(s, g.xs[0], [`${g.base.at(-1)}′`]);
      }) },
    ],
    explain: (g) => `git switch -c ${g.name} makes ${g.name} at ${g.base.at(-1)} and puts HEAD on it. The new ${plural(g.xs.length, 'commit', 'commits')} ${list(g.xs)} then move ${g.name} forward; main still points at ${g.base.at(-1)}.`,
    moral: 'The branch HEAD is on is the one that moves.',
  },
  {
    key: 'diverge', concept: 'pointers', level: 1, title: 'Two lines of work', steps: 3, kind: 'graph',
    draw(r) { const L = labels(); const base = commits(L, r.int(1, 3)); return { base, name: r.pick(NAMES), xs: commits(L, r.int(1, 2)), y: L() }; },
    setup: (g) => commitSteps(g.base),
    action: (g) => [['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main'], ['commit', g.y]],
    prompt: () => 'You are on main. Which picture shows the history after these commands?',
    wrongs: [
      { why: `thinking switching back to main brings the branch's commits along`, change: (g, right) => change(right, (s) => { setParents(s, g.y, [g.xs.at(-1)]); }) },
      { why: 'thinking the branch follows main', change: (g, right) => change(right, (s) => { s.refs[g.name] = g.y; }) },
      { why: `thinking switching branches throws away the branch's commits`, change: (g, right) => change(right, (s) => { drop(s, g.xs); s.refs[g.name] = g.base.at(-1); }) },
    ],
    explain: (g) => `${list(g.xs)} ${plural(g.xs.length, 'is', 'are')} made on ${g.name}. Switching back to main puts HEAD on main, which still points at ${g.base.at(-1)}, so ${g.y}'s parent is ${g.base.at(-1)} and the history splits in two.`,
    moral: 'Switching branches changes where your next commit goes.',
  },
  {
    key: 'switch-old', concept: 'pointers', level: 1, title: 'Back to an older branch', steps: 2, kind: 'graph',
    draw(r) { const L = labels(); const first = commits(L, r.int(1, 2)); return { first, name: r.pick(NAMES), later: commits(L, r.int(1, 2)), x: L() }; },
    setup: (g) => [...commitSteps(g.first), ['branch', g.name], ...commitSteps(g.later)],
    action: (g) => [['switch', g.name], ['commit', g.x]],
    prompt: (g) => `You are on main, and ${g.name} points at an older commit. Which picture shows the history after these commands?`,
    wrongs: [
      { why: 'thinking the commit always goes on main', steps: (g) => [['commit', g.x]] },
      { why: 'thinking switching brings the branch up to date with main first', change: (g, right) => change(right, (s) => { setParents(s, g.x, [g.later.at(-1)]); }) },
      { why: 'thinking main moves with the commit too', change: (g, right) => change(right, (s) => { s.refs.main = g.x; }) },
    ],
    explain: (g) => `git switch ${g.name} puts HEAD on ${g.name}, at ${g.first.at(-1)}. The commit ${g.x} follows ${g.first.at(-1)} and moves ${g.name}; main stays at ${g.later.at(-1)}, so the history splits.`,
    moral: 'A new commit follows whatever commit HEAD is on.',
  },
  {
    key: 'contains', concept: 'pointers', level: 1, title: 'What is on a branch?', steps: 2, kind: 'text',
    draw(r) { const L = labels(); const base = commits(L, r.int(1, 3)); return { base, name: r.pick(NAMES), xs: commits(L, r.int(1, 2)), ys: commits(L, r.int(1, 2)) }; },
    setup: (g) => [...commitSteps(g.base), ['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main'], ...commitSteps(g.ys)],
    action: () => [],
    prompt: (g) => `Which commits does the branch ${g.name} contain?`,
    query: (run, g) => run.ask('log', '--format=%s', g.name).split('\n').sort(),
    right: (g, found) => list(found),
    check: (g, found) => JSON.stringify(found) === JSON.stringify([...g.base, ...g.xs].sort()),
    wrongs: [
      { why: 'thinking a branch holds only the commits made on it', text: (g) => list(g.xs) },
      { why: 'thinking every commit is on every branch', text: (g) => list([...g.base, ...g.xs, ...g.ys].sort()) },
      { why: 'thinking a branch is only its latest commit', text: (g) => g.xs.at(-1) },
      { why: 'thinking the branch has the commits made on main after it', text: (g) => list([...g.base, ...g.ys].sort()) },
    ],
    explain: (g) => `A branch contains every commit you can reach from it by following parents: ${list([...g.xs].reverse())}, then ${list([...g.base].reverse())}. ${list(g.ys)} came after the split, on main, so ${g.name} does not contain ${plural(g.ys.length, 'it', 'them')}. git log ${g.name} lists exactly these.`,
    moral: 'A branch contains its whole history, back to the first commit.',
  },

  // ------------------------------------------------------------------ level 2: merging and remotes
  {
    key: 'fast-forward', concept: 'merging', level: 2, title: 'A fast-forward', steps: 2, kind: 'graph',
    draw(r) { const L = labels(); return { base: commits(L, r.int(1, 3)), name: r.pick(NAMES), xs: commits(L, r.int(1, 3)) }; },
    setup: (g) => [...commitSteps(g.base), ['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main']],
    action: (g) => [['merge', g.name]],
    prompt: () => 'You are on main. Which picture shows the history after this merge?',
    wrongs: [
      { why: 'thinking every merge makes a merge commit', steps: (g) => [['merge-noff', g.name]] },
      { why: 'thinking a merge copies the commits onto main', steps: (g) => g.xs.map((x) => ['cherry-pick', x]) },
      { why: 'thinking a merge moves the branch back to main', change: (g, right) => change(right, (s) => { s.refs[g.name] = g.base.at(-1); }) },
    ],
    explain: (g) => `Here main has nothing that ${g.name} lacks: ${g.name} is just further along the same line. So git fast-forwards: it slides main forward to ${g.xs.at(-1)}. No new commit is made, and ${g.name} does not move.`,
    moral: 'When one branch is just behind the other, a merge only moves a pointer.',
  },
  {
    key: 'three-way', concept: 'merging', level: 2, title: 'A real merge', steps: 3, kind: 'graph',
    draw(r) { const L = labels(); const base = commits(L, r.int(1, 2)); return { base, name: r.pick(NAMES), xs: commits(L, r.int(1, 2)), ys: commits(L, r.int(1, 2)) }; },
    setup: (g) => [...commitSteps(g.base), ['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main'], ...commitSteps(g.ys)],
    action: (g) => [['merge', g.name]],
    prompt: () => 'You are on main. Which picture shows the history after this merge?',
    wrongs: [
      { why: 'thinking merge and rebase do the same thing', steps: (g) => [['rebase', g.name]] },
      { why: 'thinking a merge moves both branches', change: (g, right) => change(right, (s) => { s.refs[g.name] = 'M'; }) },
      { why: `thinking a merge can just fast-forward, dropping main's own commits`, change: (g, right) => change(right, (s) => { drop(s, ['M', ...g.ys]); s.refs.main = g.xs.at(-1); }) },
      { why: 'thinking a merge commit has only one parent', change: (g, right) => change(right, (s) => { setParents(s, 'M', [g.ys.at(-1)]); }) },
    ],
    explain: (g) => `Both branches have commits the other lacks (${list(g.xs)} on ${g.name}, ${list(g.ys)} on main), so git cannot fast-forward. It makes a merge commit M with two parents, ${g.ys.at(-1)} and ${g.xs.at(-1)}, and moves main to it. ${g.name} stays where it was.`,
    moral: 'A merge commit has two parents and moves only the current branch.',
  },
  {
    key: 'pull-merge', concept: 'remote', level: 2, title: 'Why did pull make a merge?', steps: 3, kind: 'graph',
    draw(r) { const L = labels(); return { base: commits(L, r.int(1, 3)), ts: commits(L, r.int(1, 2)), ys: commits(L, r.int(1, 2)) }; },
    setup: (g) => [...commitSteps(g.base), ['push'], ...g.ts.map((t) => ['teammate-commit', t]), ...commitSteps(g.ys)],
    action: () => [['pull']],
    prompt: (g) => `You pushed ${g.base.at(-1)}. A teammate then pushed ${list(g.ts)}, and you committed ${list(g.ys)} without pulling. Which picture shows the history after git pull?`,
    wrongs: [
      { why: 'thinking a pull always keeps the history in one line', steps: () => [['pull-rebase']] },
      { why: `thinking a pull replaces your commits with your teammate's`, change: (g, right) => change(right, (s) => { drop(s, ['M', ...g.ys]); s.refs.main = g.ts.at(-1); }) },
      { why: 'thinking a pull only downloads', steps: () => [['fetch']] },
      { why: 'thinking a merge moves origin/main too', change: (g, right) => change(right, (s) => { s.refs['origin/main'] = 'M'; }) },
    ],
    explain: (g) => `git pull is git fetch (which moves origin/main to ${g.ts.at(-1)}) followed by git merge origin/main. Your ${list(g.ys)} and the teammate's ${list(g.ts)} both follow ${g.base.at(-1)}, so the merge cannot fast-forward and makes M with two parents. origin/main stays at ${g.ts.at(-1)} until you push.`,
    moral: 'Pull is fetch plus merge: if both sides moved, you get a merge commit.',
  },
  {
    key: 'fetch', concept: 'remote', level: 2, title: 'Fetch', steps: 2, kind: 'graph',
    draw(r) { const L = labels(); return { base: commits(L, r.int(1, 3)), ts: commits(L, r.int(1, 3)), y: r.next() < 0.6 ? L() : null }; },
    setup: (g) => [...commitSteps(g.base), ['push'], ...g.ts.map((t) => ['teammate-commit', t]), ...(g.y ? [['commit', g.y]] : [])],
    action: () => [['fetch']],
    prompt: (g) => `A teammate pushed ${list(g.ts)} after your ${g.base.at(-1)}.${g.y ? ` You have since committed ${g.y}.` : ''} Which picture shows the history after git fetch?`,
    wrongs: [
      { why: 'thinking fetch also merges', steps: () => [['pull']] },
      { why: 'thinking fetch changes nothing you can see', change: (g, right, before) => before },
      { why: 'thinking fetch moves your own main', change: (g, right) => change(right, (s) => { if (g.y) drop(s, [g.y]); s.refs.main = g.ts.at(-1); }) },
    ],
    explain: (g) => `git fetch downloads ${list(g.ts)} and moves origin/main, your record of the shared repository, to ${g.ts.at(-1)}. Your own main is untouched${g.y ? `, still at ${g.y}` : ''}; merging is a separate step.`,
    moral: 'Fetch updates origin/main and nothing else.',
  },
  {
    key: 'cherry-pick', concept: 'rewriting', level: 2, title: 'Cherry-pick', steps: 2, kind: 'graph',
    draw(r) { const L = labels(); const base = commits(L, r.int(1, 2)); return { base, name: r.pick(NAMES), xs: commits(L, r.int(2, 3)), y: r.next() < 0.5 ? L() : null }; },
    setup: (g) => [...commitSteps(g.base), ['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main'], ...(g.y ? [['commit', g.y]] : [])],
    action: (g) => [['cherry-pick', g.xs[0]]],
    prompt: () => 'You are on main. Which picture shows the history after this cherry-pick?',
    wrongs: [
      { why: 'thinking cherry-pick moves the commit off its branch', change: (g, right) => change(right, (s) => { drop(s, [`${g.xs[0]}′`]); setParents(s, g.xs[1], [g.base.at(-1)]); setParents(s, g.xs[0], [g.y ?? g.base.at(-1)]); s.refs.main = g.xs[0]; }) },
      { why: 'thinking cherry-pick brings the whole branch', steps: (g) => [['merge', g.name]] },
      { why: `thinking cherry-pick takes the branch's latest commit`, steps: (g) => [['cherry-pick', g.xs.at(-1)]] },
    ],
    explain: (g) => `git cherry-pick ${g.xs[0]} makes a new commit on main with the same change as ${g.xs[0]}: a copy, ${g.xs[0]}′, with a new parent and so a new hash. ${g.xs[0]} itself stays on ${g.name}, and nothing else comes along.`,
    moral: 'Cherry-pick copies one commit; the original stays where it was.',
  },
  {
    key: 'amend', concept: 'rewriting', level: 2, title: 'Amend', steps: 2, kind: 'graph',
    draw(r) { const L = labels(); return { base: commits(L, r.int(2, 4)), name: r.next() < 0.5 ? r.pick(NAMES) : null }; },
    setup: (g) => [...commitSteps(g.base), ...(g.name ? [['branch', g.name]] : [])],
    action: () => [['amend']],
    prompt: (g) => `You are on main and fix a typo in the last commit. Which picture shows the history after git commit --amend?`,
    wrongs: [
      { why: 'thinking amend adds a new commit on top', change: (g, right) => change(right, (s) => { setParents(s, `${g.base.at(-1)}′`, [g.base.at(-1)]); if (!s.commits.some((c) => c.id === g.base.at(-1))) add(s, g.base.at(-1), g.base.length > 1 ? [g.base.at(-2)] : []); }) },
      { why: 'thinking amend edits the commit in place, keeping it the same commit', change: (g, right, before) => before },
      { why: 'thinking other branches follow the amended commit', change: (g, right) => (g.name ? change(right, (s) => { drop(s, [g.base.at(-1)]); s.refs[g.name] = `${g.base.at(-1)}′`; }) : null) },
      { why: 'thinking amend undoes the last commit', steps: () => [['reset-hard', 'HEAD~1']] },
    ],
    explain: (g) => `A commit can't be changed. Amend makes a new commit, ${g.base.at(-1)}′, with the fix and the same parent, and moves main to it.${g.name ? ` ${g.name} still points at the old ${g.base.at(-1)}, which is why both show.` : ` The old ${g.base.at(-1)} is no longer on any branch.`}`,
    moral: 'Amend replaces the last commit with a new one; it never edits a commit.',
  },
  {
    key: 'stash', concept: 'undoing', level: 2, title: 'Where did my change go?', steps: 2, kind: 'text',
    draw(r) { const L = labels(); return { base: commits(L, r.int(1, 4)), name: r.next() < 0.5 ? r.pick(NAMES) : null }; },
    setup: (g) => [...commitSteps(g.base), ...(g.name ? [['branch', g.name]] : []), ['edit']],
    action: () => [['stash']],
    prompt: (g) => `You edited notes.txt on main but did not commit. After git stash, where is the change?`,
    query: (run, g) => ({ clean: run.ask('status', '--porcelain') === '', stashes: run.ask('stash', 'list').split('\n').filter(Boolean).length, tip: run.ask('log', '-1', '--format=%s', 'main') }),
    check: (g, f) => f.clean && f.stashes === 1 && f.tip === g.base.at(-1),
    right: (g) => `Saved in the stash; your files are back to ${g.base.at(-1)}`,
    wrongs: [
      { why: 'thinking stash makes an ordinary commit on your branch', text: () => 'In a new commit on main' },
      { why: 'thinking stash throws the change away', text: () => 'Gone for good' },
      { why: 'thinking stash sends the change to the shared repository', text: () => 'Pushed to origin' },
      { why: 'thinking stash moves the change to another branch', text: (g) => (g.name ? `On the branch ${g.name}` : null) },
    ],
    explain: (g) => `git stash saves your uncommitted change in the stash (as a hidden commit that no branch points to) and puts your files back to the last commit, ${g.base.at(-1)}. main does not move. git stash pop brings the change back.`,
    moral: 'The stash is a shelf beside your branches, not a commit on one.',
  },

  // ------------------------------------------------------------------ level 3: rebasing and recovering
  {
    key: 'rebase', concept: 'rewriting', level: 3, title: 'Rebase', steps: 3, kind: 'graph',
    draw(r) { const L = labels(); const base = commits(L, r.int(1, 2)); return { base, name: r.pick(NAMES), xs: commits(L, r.int(1, 2)), ys: commits(L, r.int(1, 2)) }; },
    setup: (g) => [...commitSteps(g.base), ['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main'], ...commitSteps(g.ys), ['switch', g.name]],
    action: () => [['rebase', 'main']],
    prompt: (g) => `You are on ${g.name}. Which picture shows the history after this rebase?`,
    wrongs: [
      { why: 'thinking rebase is a merge', steps: () => [['merge', 'main']] },
      { why: 'thinking rebase changes nothing', change: (g, right, before) => before },
      { why: 'thinking rebase moves the original commits rather than copying them', change: (g, right) => change(right, (s) => { s.commits.forEach((c) => { c.id = c.id.replace('′', ''); c.parents = c.parents.map((p) => p.replace('′', '')); }); s.refs[g.name] = g.xs.at(-1); }) },
      { why: 'thinking rebase moves main too', change: (g, right) => change(right, (s) => { s.refs.main = `${g.xs.at(-1)}′`; }) },
    ],
    explain: (g) => `Rebase replays ${g.name}'s own commits, ${list(g.xs)}, on top of main's tip ${g.ys.at(-1)}. Each replay is a new commit (${list(g.xs.map((x) => `${x}′`))}) with a new parent and hash, and ${g.name} moves to the last one. The originals are no longer on any branch. main does not move.`,
    moral: 'Rebase copies your commits onto a new base: new commits, a straight line.',
  },
  {
    key: 'rebase-direction', concept: 'rewriting', level: 3, title: 'Which way does rebase go?', steps: 3, kind: 'graph',
    draw(r) { const L = labels(); const base = commits(L, r.int(1, 2)); return { base, name: r.pick(NAMES), xs: commits(L, r.int(1, 2)), ys: commits(L, r.int(1, 2)) }; },
    setup: (g) => [...commitSteps(g.base), ['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main'], ...commitSteps(g.ys)],
    action: (g) => [['rebase', g.name]],
    prompt: (g) => `You are on main. Which picture shows the history after git rebase ${g.name}?`,
    wrongs: [
      { why: 'thinking rebase moves the other branch onto yours', steps: (g) => [['switch', g.name], ['rebase', 'main'], ['switch', 'main']] },
      { why: 'thinking rebase is a merge', steps: (g) => [['merge', g.name]] },
      { why: 'thinking rebase changes nothing', change: (g, right, before) => before },
      { why: 'thinking rebase moves the other branch too', change: (g, right) => change(right, (s) => { s.refs[g.name] = `${g.ys.at(-1)}′`; }) },
    ],
    explain: (g) => `Rebase always moves the branch you are on. On main, git rebase ${g.name} replays main's own commits, ${list(g.ys)}, on top of ${g.name}'s tip ${g.xs.at(-1)}, as ${list(g.ys.map((y) => `${y}′`))}. ${g.name} does not move. (Rebasing a shared main like this rewrites history others have.)`,
    moral: 'Rebase moves the current branch onto the one you name, never the other way.',
  },
  {
    key: 'revert', concept: 'undoing', level: 3, title: 'Revert', steps: 2, kind: 'graph',
    draw(r) { const L = labels(); return { base: commits(L, r.int(2, 4)), name: r.next() < 0.4 ? r.pick(NAMES) : null }; },
    setup: (g) => [...commitSteps(g.base.slice(0, -1)), ...(g.name ? [['branch', g.name]] : []), ['commit', g.base.at(-1)]],
    action: () => [['revert', 'HEAD']],
    prompt: (g) => `${g.base.at(-1)} has a bug. You are on main. Which picture shows the history after git revert HEAD?`,
    wrongs: [
      { why: 'thinking revert deletes the commit', steps: () => [['reset-hard', 'HEAD~1']] },
      { why: 'thinking revert just moves the branch back', change: (g, right) => change(right, (s) => { drop(s, ['R']); s.refs.main = g.base.at(-2); }) },
      { why: 'thinking revert replaces the bad commit', change: (g, right) => change(right, (s) => { drop(s, [g.base.at(-1)]); setParents(s, 'R', [g.base.at(-2)]); }) },
    ],
    explain: (g) => `Revert adds a new commit, R, that undoes ${g.base.at(-1)}'s change. ${g.base.at(-1)} stays in the history, so nothing anyone else has is rewritten. That makes revert the safe undo for work already shared.`,
    moral: 'Revert undoes a change by adding a commit; history only grows.',
  },
  {
    key: 'reset-hard', concept: 'undoing', level: 3, title: 'Reset', steps: 2, kind: 'graph',
    draw(r) { const L = labels(); const base = commits(L, r.int(2, 4)); return { base, k: r.int(1, Math.min(2, base.length - 1)), name: r.next() < 0.5 ? r.pick(NAMES) : null }; },
    setup: (g) => [...commitSteps(g.base), ...(g.name ? [['branch', g.name]] : [])],
    action: (g) => [['reset-hard', `HEAD~${g.k}`]],
    prompt: (g) => `You are on main. Which picture shows the history after git reset --hard HEAD~${g.k}?`,
    wrongs: [
      { why: 'thinking reset adds an undo commit', steps: (g) => (g.k === 1 ? [['revert', 'HEAD']] : null) },
      { why: 'thinking reset removes the commits from every branch', change: (g, right) => (g.name ? change(right, (s) => { drop(s, g.base.slice(-g.k)); s.refs[g.name] = g.base.at(-1 - g.k); }) : null) },
      { why: 'thinking reset moves HEAD but not the branch', change: (g, right, before) => change(before, (s) => { s.head = { detached: g.base.at(-1 - g.k) }; }) },
      { why: 'thinking reset --hard changes only your files, not the history', change: (g, right, before) => before },
      { why: 'counting HEAD~ one commit too far back', change: (g, right) => (g.base.length > g.k + 1 ? change(right, (s) => { drop(s, [g.base.at(-1 - g.k)].filter(() => !g.name)); s.refs.main = g.base.at(-2 - g.k); }) : null) },
    ],
    explain: (g) => `HEAD~${g.k} is the commit ${g.k} ${plural(g.k, 'step', 'steps')} back from HEAD: ${g.base.at(-1 - g.k)}. reset --hard moves main there and resets your files. ${list(g.base.slice(-g.k))} ${plural(g.k, 'is', 'are')} no longer on main${g.name ? `, but ${g.name} still points at ${g.base.at(-1)}, so ${plural(g.k, 'it shows', 'they show')}` : ` (git keeps ${plural(g.k, 'it', 'them')} for a while, and git reflog can find ${plural(g.k, 'it', 'them')})`}.`,
    moral: 'Reset moves the current branch; other branches keep what they point at.',
  },
  {
    key: 'detached', concept: 'undoing', level: 3, title: 'Detached HEAD', steps: 3, kind: 'graph',
    draw(r) { const L = labels(); const base = commits(L, r.int(3, 5)); return { base, at: base[r.int(0, base.length - 2)], xs: commits(L, r.int(1, 2)) }; },
    setup: (g) => commitSteps(g.base),
    action: (g) => [['detach', g.at], ...commitSteps(g.xs)],
    prompt: (g) => `You are on main. ${g.at} stands for that commit's hash. Which picture shows the history after these commands?`,
    wrongs: [
      { why: 'thinking checking out an old commit rewinds main', steps: (g) => [['reset-hard', g.at], ...commitSteps(g.xs)] },
      { why: 'thinking the commit lands on the end of main as usual', steps: (g) => commitSteps(g.xs) },
      { why: 'thinking HEAD is still on main', change: (g, right) => change(right, (s) => { s.head = { branch: 'main' }; }) },
    ],
    explain: (g) => `Checking out a commit rather than a branch puts HEAD directly on ${g.at}: a "detached HEAD". The new ${plural(g.xs.length, 'commit', 'commits')} ${list(g.xs)} ${plural(g.xs.length, 'follows', 'follow')} ${g.at}, and HEAD moves along, but no branch does. main stays at ${g.base.at(-1)}. Make a branch (git switch -c) before you leave, or ${plural(g.xs.length, 'it', 'they')} will be hard to find.`,
    moral: 'Detached HEAD means no branch is moving with you.',
  },
  {
    key: 'delete-unmerged', concept: 'undoing', level: 3, title: 'A deleted branch', steps: 2, kind: 'text',
    draw(r) { const L = labels(); const base = commits(L, r.int(1, 3)); return { base, name: r.pick(NAMES), xs: commits(L, r.int(1, 3)) }; },
    setup: (g) => [...commitSteps(g.base), ['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main']],
    action: (g) => [['delete-branch', g.name]],
    prompt: (g) => `${g.name} was never merged. After git branch -D ${g.name}, what happened to ${list(g.xs)}?`,
    query: (run, g) => ({
      exist: g.xs.every((x) => { try { run.ask('cat-file', '-e', run.hashOf(x)); return true; } catch { return false; } }),
      onBranch: run.ask('branch', '--contains', run.hashOf(g.xs[0])) !== '',
      inReflog: run.ask('reflog', '--format=%s').split('\n').some((s) => g.xs.includes(s)),
    }),
    check: (g, f) => f.exist && !f.onBranch && f.inReflog,
    right: () => 'Still there, on no branch; the reflog can find them',
    wrongs: [
      { why: 'thinking a deleted branch deletes its commits', text: () => 'Deleted along with the branch' },
      { why: `thinking a branch's commits are already on main`, text: () => 'Kept, because they are on main' },
      { why: 'thinking -D only hides the branch', text: (g) => `Still on ${g.name}, which is hidden` },
    ],
    explain: (g) => `Deleting a branch deletes only the pointer. ${list(g.xs)} still exist, but no branch reaches them, so they vanish from the picture. git keeps unreachable commits for a while (30 days by default), and git reflog lists them, so git branch ${g.name} followed by the last one's hash brings them back.`,
    moral: 'Deleting a branch deletes a name, not the commits; the reflog remembers.',
  },
  {
    key: 'delete-merged', concept: 'merging', level: 2, title: 'Done with a branch', steps: 2, kind: 'graph',
    draw(r) { const L = labels(); const base = commits(L, r.int(1, 2)); return { base, name: r.pick(NAMES), xs: commits(L, r.int(1, 2)), ys: r.next() < 0.5 ? commits(L, 1) : [] }; },
    setup: (g) => [...commitSteps(g.base), ['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main'], ...commitSteps(g.ys), ['merge-noff', g.name]],
    action: (g) => [['delete-merged', g.name]],
    prompt: (g) => `${g.name} is merged into main. Which picture shows the history after git branch -d ${g.name}?`,
    wrongs: [
      { why: 'thinking a deleted branch deletes its commits', change: (g, right) => change(right, (s) => { drop(s, g.xs); setParents(s, 'M', [g.ys.at(-1) ?? g.base.at(-1)]); }) },
      { why: 'thinking deleting a branch undoes its merge', change: (g, right) => change(right, (s) => { drop(s, [...g.xs, 'M']); s.refs.main = g.ys.at(-1) ?? g.base.at(-1); }) },
      { why: 'thinking the commits move onto main as copies', change: (g, right) => change(right, (s) => { drop(s, g.xs); setParents(s, 'M', [g.ys.at(-1) ?? g.base.at(-1)]); g.xs.forEach((x, i) => add(s, `${x}′`, [i ? `${g.xs[i - 1]}′` : 'M'])); s.refs.main = `${g.xs.at(-1)}′`; }) },
    ],
    explain: (g) => `git branch -d deletes only the name ${g.name}, and only because it is merged. ${list(g.xs)} ${plural(g.xs.length, 'is', 'are')} still reachable from main through the merge commit M, so the picture keeps ${plural(g.xs.length, 'it', 'them')}.`,
    moral: 'Once merged, a branch name is just a bookmark you can throw away.',
  },

  // ------------------------------------------------------------------ Sunday capstones (level 4)
  {
    key: 'cap-feature', concept: 'mixed', level: 4, title: 'A feature, start to finish', steps: 5, kind: 'graph',
    draw(r) { const L = labels(); const base = commits(L, r.int(1, 2)); return { base, name: r.pick(NAMES), xs: commits(L, r.int(1, 2)), ys: commits(L, r.int(1, 2)) }; },
    setup: (g) => commitSteps(g.base),
    action: (g) => [['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main'], ...commitSteps(g.ys), ['merge', g.name]],
    prompt: () => 'You start on main. Which picture shows the history after all of these commands?',
    wrongs: [
      { why: 'thinking merge and rebase do the same thing', steps: (g) => [['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main'], ...commitSteps(g.ys), ['rebase', g.name]] },
      { why: 'thinking switching back to main brings the branch along', change: (g, right) => change(right, (s) => { drop(s, ['M']); setParents(s, g.ys[0], [g.xs.at(-1)]); s.refs.main = g.ys.at(-1); }) },
      { why: 'thinking a merge moves both branches', change: (g, right) => change(right, (s) => { s.refs[g.name] = 'M'; }) },
      { why: `thinking a merge can just fast-forward, dropping main's own commits`, change: (g, right) => change(right, (s) => { drop(s, ['M', ...g.ys]); s.refs.main = g.xs.at(-1); }) },
    ],
    explain: (g) => `${list(g.xs)} go on ${g.name}; back on main, ${list(g.ys)} ${plural(g.ys.length, 'follows', 'follow')} ${g.base.at(-1)}, so the history splits. The merge cannot fast-forward, so it makes M with parents ${g.ys.at(-1)} and ${g.xs.at(-1)}, and only main moves.`,
    moral: 'Branch, commit, switch, merge: each step moves exactly one pointer.',
  },
  {
    key: 'cap-rebase-ff', concept: 'mixed', level: 4, title: 'Rebase, then merge', steps: 5, kind: 'graph',
    draw(r) { const L = labels(); const base = commits(L, r.int(1, 2)); return { base, name: r.pick(NAMES), xs: commits(L, r.int(1, 2)), ys: commits(L, r.int(1, 2)) }; },
    setup: (g) => [...commitSteps(g.base), ['switch-c', g.name], ...commitSteps(g.xs), ['switch', 'main'], ...commitSteps(g.ys), ['switch', g.name]],
    action: (g) => [['rebase', 'main'], ['switch', 'main'], ['merge', g.name]],
    prompt: (g) => `You are on ${g.name}. Which picture shows the history after these commands?`,
    wrongs: [
      { why: 'thinking rebase is a merge', steps: (g) => [['merge', 'main'], ['switch', 'main'], ['merge', g.name]] },
      { why: 'thinking rebase moves the original commits rather than copying them', change: (g, right) => change(right, (s) => { s.commits.forEach((c) => { c.id = c.id.replace('′', ''); c.parents = c.parents.map((p) => p.replace('′', '')); }); s.refs[g.name] = g.xs.at(-1); s.refs.main = g.xs.at(-1); }) },
      { why: 'thinking every merge makes a merge commit', steps: (g) => [['rebase', 'main'], ['switch', 'main'], ['merge-noff', g.name]] },
      { why: 'thinking the merge brings back the old commits too', change: (g, right) => change(right, (s) => { add(s, 'M', [`${g.xs.at(-1)}′`, g.xs.at(-1)]); g.xs.forEach((x, i) => add(s, x, [i ? g.xs[i - 1] : g.base.at(-1)])); s.refs.main = 'M'; }) },
    ],
    explain: (g) => `The rebase copies ${list(g.xs)} onto ${g.ys.at(-1)} as ${list(g.xs.map((x) => `${x}′`))}. Now main is simply behind ${g.name}, so the merge fast-forwards main to ${g.xs.at(-1)}′: one straight line, no merge commit.`,
    moral: 'Rebase first, and the merge becomes a fast-forward.',
  },
  {
    key: 'cap-oops-main', concept: 'mixed', level: 4, title: 'Oops, that was meant for a branch', steps: 5, kind: 'graph',
    draw(r) { const L = labels(); return { base: commits(L, r.int(1, 3)), xs: commits(L, r.int(1, 2)), name: r.pick(NAMES) }; },
    setup: (g) => commitSteps(g.base),
    action: (g) => [...commitSteps(g.xs), ['branch', g.name], ['reset-hard', `HEAD~${g.xs.length}`], ['switch', g.name]],
    prompt: (g) => `You committed ${list(g.xs)} on main by mistake, then ran these commands. Which picture shows the history now?`,
    wrongs: [
      { why: 'thinking reset deletes the commits everywhere', change: (g, right) => change(right, (s) => { drop(s, g.xs); s.refs[g.name] = g.base.at(-1); }) },
      { why: 'thinking git branch moves the commits off main by itself', steps: (g) => [...commitSteps(g.xs), ['branch', g.name], ['switch', g.name]] },
      { why: 'thinking HEAD stays on main', change: (g, right) => change(right, (s) => { s.head = { branch: 'main' }; }) },
    ],
    explain: (g) => `git branch ${g.name} puts a new pointer at ${g.xs.at(-1)}. reset --hard HEAD~${g.xs.length} moves only main, back to ${g.base.at(-1)}. ${g.name} still points at ${g.xs.at(-1)}, so ${plural(g.xs.length, 'the commit is', 'the commits are')} safe, and git switch puts you there.`,
    moral: 'To move commits to a branch: make the branch, then move main back.',
  },
  {
    key: 'cap-pull-rebase', concept: 'mixed', level: 4, title: 'Pull with rebase, then push', steps: 5, kind: 'graph',
    draw(r) { const L = labels(); return { base: commits(L, r.int(1, 3)), ts: commits(L, r.int(1, 2)), ys: commits(L, r.int(1, 2)) }; },
    setup: (g) => [...commitSteps(g.base), ['push'], ...g.ts.map((t) => ['teammate-commit', t]), ...commitSteps(g.ys)],
    action: () => [['pull-rebase'], ['push']],
    prompt: (g) => `A teammate pushed ${list(g.ts)}; you committed ${list(g.ys)}. Which picture shows the history after these commands?`,
    wrongs: [
      { why: 'thinking pull --rebase makes a merge commit like pull', steps: () => [['pull'], ['push']] },
      { why: 'thinking rebase moves your original commits rather than copying them', change: (g, right) => change(right, (s) => { s.commits.forEach((c) => { c.id = c.id.replace('′', ''); c.parents = c.parents.map((p) => p.replace('′', '')); }); s.refs.main = g.ys.at(-1); s.refs['origin/main'] = g.ys.at(-1); }) },
      { why: 'thinking push is not needed for origin/main to move', change: (g, right) => change(right, (s) => { s.refs['origin/main'] = g.ts.at(-1); }) },
      { why: `thinking a pull replaces your commits with your teammate's`, change: (g, right) => change(right, (s) => { drop(s, g.ys.map((y) => `${y}′`)); s.refs.main = g.ts.at(-1); s.refs['origin/main'] = g.ts.at(-1); }) },
    ],
    explain: (g) => `git pull --rebase fetches ${list(g.ts)}, then replays your ${list(g.ys)} on top of ${g.ts.at(-1)} as ${list(g.ys.map((y) => `${y}′`))}: a straight line. Push then sends ${plural(g.ys.length, 'it', 'them')}, and origin/main moves to ${g.ys.at(-1)}′.`,
    moral: 'pull --rebase keeps shared history in one line by copying your local commits.',
  },
];

module.exports = { TEMPLATES };
