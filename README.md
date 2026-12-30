# GitFables

What does git really do? A daily puzzle that shows a small commit history, drawn as a graph, and some commands, and asks which picture shows the history afterwards. One choice is what git actually produced; each of the other three is what a classic misunderstanding predicts: that a branch is a copy of the files, that a rebase changes nothing, that deleting a branch deletes its commits. It is on the Computing shelf, and is built on [FablesCore](https://github.com/Collegeville/FablesCore).

> **Spoiler notice:** the puzzles and their answers are open content, and you're welcome to browse them. Reading ahead will spoil your own fun, so play first: [play GitFables](https://collegeville.github.io/GitFables/).

## Concepts

| Concept | Puzzles about | Common misunderstandings |
| --- | --- | --- |
| Commits and branches (`pointers`) | Committing, git branch, git switch, what a branch contains | A branch is a copy of the files; every branch moves with a commit; git branch switches to the new branch |
| Merging (`merging`) | Fast-forwards, merge commits, deleting a merged branch | Every merge makes a merge commit; a merge moves both branches; deleting a branch undoes its merge |
| Fetch, pull and push (`remote`) | git fetch, git pull | Fetch also merges; pull always keeps history in a line; a pull replaces your commits |
| Rebase, amend and cherry-pick (`rewriting`) | Rebasing in either direction, amending, cherry-picking | Rebase changes nothing, or moves the original commits; amend edits a commit in place; cherry-pick moves a commit |
| Undoing and recovering (`undoing`) | Revert, reset, detached HEAD, the stash, a deleted branch | Revert deletes a commit; reset removes commits from every branch; a deleted branch deletes its commits |
| Mixed (Sunday capstones) | A feature start to finish, rebase then merge, moving commits off main, pull --rebase and push | Several of these at once |

Every puzzle ends with a one-line moral and, where the commands have one, the GitHub Desktop equivalent ("git merge is Branch > Merge into current branch").

## Preview

In GitHub Desktop, choose **Repository > Show in Finder** and double-click `index.html`. Add `?date=2026-12-10` to the end of the address to play another day; the bank covers 2026-12-09 through 2027-03-14. To read every puzzle with its answer and explanation, double-click `review.html` instead.

## How the puzzles are made and checked

No answer is written by hand: git makes every one.

- **Templates.** `tools/templates.js` has 20 templates across the five concepts at levels 1 to 3 (Monday starts with commits and branches as pointers; merges, rebases and recovering from mistakes come later in the week), and 4 Sunday capstones. Each draws a small history (how many commits, which branch names) and the commands the player sees.
- **Real git.** `tools/git.js` replays the history and the commands in a throwaway repository with real git, with fixed dates so every run gives the same hashes, and reads back the branches, HEAD and every reachable commit. Each commit's message is its label (A, B, C); a commit git rewrote (by rebase, amend or cherry-pick) keeps its message but gets a new hash, and is drawn with a prime (C′). Puzzles about pull and fetch use a second repository as the shared one, and a third as a teammate who pushes.
- **Wrong choices.** Each is a named misunderstanding. Where git can act it out, it does: "merge and rebase are the same" is drawn by running git rebase instead. Otherwise the picture is made from git's own before and after pictures, changed the way the misunderstanding predicts ("a deleted branch deletes its commits" removes them).
- **The checker.** `tools/check.js` rejects a draw, and draws again, if git refuses the commands, if a wrong picture is identical to the right one or to another wrong one, if a picture points at a commit it does not show, or (for the few questions answered in words) if git's own answer disagrees with the right text: for example, after git branch -D, the checker asks git whether the commits still exist, whether any branch reaches them, and whether the reflog lists them. Across the bank, the right answer is first, second, third and last about equally often. The build prints how many draws each check rejected (77 in the first edition, almost all repeats of earlier puzzles).
- **Pictures.** `tools/layout.js` places each commit in a column (oldest on the left) and a lane (main on top), and the game draws it as SVG in the page's own colors. Every picture also has a description in words, read out by screen readers and shown on the review page.
- **The builder.** `node tools/build-bank.js` (or ask Claude to) plans the weeks, makes every slot, and writes `puzzles/bank.js`. It needs Node and git, and takes about two minutes.
- **Weeks.** Each week takes two templates from each of levels 1, 2 and 3, spread over the concepts, and climbs from Monday to Saturday by difficulty; Sunday is a capstone. In the daily track a template returns only after two weeks, with a new history, and no two puzzles anywhere in the bank are alike.
- **Difficulty** is scored from the template's level, the number of commands to follow, and the size of the history.
- **The bank** starts on launch day, Wednesday 2026-12-09: launch week runs Wednesday to Sunday (its Monday and Tuesday puzzles are held for 2027-03-22 and 23), then thirteen full weeks from Monday 2026-12-14 through 2027-03-14, 96 daily puzzles, plus the two held ones (98 in all), and 104 Unlimited puzzles: five from each template and one from each capstone. `test/fixtures/bank-v1.json` pins the first edition: later editions append weeks and Unlimited puzzles and never change a published puzzle, its ID or its number. **Every day is filled only through 2027-03-14**; after that, FablesCore replays the collection on days without a new puzzle, until more weeks are added.

To add puzzles: add templates, append a new block of weeks and Unlimited slots after the last ones (as CodeFables' editions do), rebuild, and pin the old bank in a new fixture.

## Publishing

`.github/workflows/publish.yml` runs just after midnight US Central every day, on every push to `main`, and on demand. It runs the tests (GitHub's runners have git), builds `dist/` with `tools/build-site.js`, and deploys to GitHub Pages. Only daily puzzles through today are published, so tomorrow's answers cannot be read from the site.

## One-time settings

On the GitHub website, in this repo:

1. **Settings > Pages > Source:** choose **GitHub Actions**.
2. **Settings > Actions > General > Workflow permissions:** tick **Allow GitHub Actions to create and approve pull requests**, so the FablesCore update workflow can open pull requests.

## FablesCore

The `fables-core` folder is a copy of FablesCore (see `fables-core/VERSION`). The **Update FablesCore** workflow checks weekly for a newer release and opens a pull request with it.

## Decisions

- Answers come from running git, not from a model of git: if git's behavior ever changes, the build shows it.
- Commands use git switch for branches (git's current advice) and git checkout only for checking out a single commit, which is where people meet "detached HEAD".
- GitHub Desktop equivalents are named only where Desktop has a clear one; reset --hard, checking out a commit, and git branch without switching have none, so none is named.
- Two tries per puzzle.
- The color is a steel blue, between the navy and the bright blues of other Fables games; the icon is three commits branching, one in orange.

## Tests

`npm test` (Node 20 or later and git; about two minutes). It rebuilds the bank, so git runs every puzzle again, and checks it matches the committed file; checks the bank against the core's rules; checks that every explanation names the misunderstanding behind each wrong choice and the GitHub Desktop step where there is one, that answer places are balanced, that templates don't repeat within two weeks, and that the first edition is unchanged; checks git itself on the classic cases (fast-forward, merge commit, rebase copies, deleted branch, revert); plants errors to show the checker catches them; and checks the published-site build.

## License

Code is under the [MIT License](LICENSE). Documents, written content, images, audio, and video are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see [LICENSE-CONTENT](LICENSE-CONTENT). © 2026 Michael A. Heroux.

## Image policy

No photos or likenesses of any real person, living or dead, appear in this repo or on anything built from it. All images, including the icon and the commit graphs, are created together with Claude, so Michael A. Heroux owns them and they are licensed CC BY 4.0. The only exception is Michael himself: his standard professional portrait and an occasional informal photo. Any other exception needs Michael's explicit approval for that specific case. Future contributors, including AI coding sessions, must follow this policy.
