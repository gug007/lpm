# Feature QA: Review, Git & files (area `git`)

Finished on 2026-12-20. I tested all 20 features from `GIT_AREA` and found 11 issues. All 11 are fixed and checked in a rebuilt app, with the same steps run on the old and the new build. Three related gaps are still open. Nothing is committed.

A code cleanup followed that check. It was tested with the automated checks below, not in the running app.

The test app ran on its own data folder, with local bare repos as `origin` and stand-ins for `gh`, `glab` and the agent CLIs. Nothing reached GitHub, GitLab or a paid model. Where a video says Claude fixed the checks, the stand-in agent did.

## Issues

Paths under `src-tauri/` and `src/` are in `desktop/frontend/`.

### 1. A renamed file looks all new in Review: fixed
- **Symptom:** Review shows every line of a staged rename as added, and the Commit dialog counts the whole file (+5 for one added line).
- **Repro:** `git mv` a file, add one line, stage it, press ⌘⇧R.
- **Cause:** lpm asked Git about the new path only, and Git can't pair a rename from one path. The line count also turned rename detection off.
- **Fix:** `src-tauri/src/git.rs`, `gitdiscards.rs`, `gitlines.rs`
- **Not covered:** the diff that opens under a file in the Commit dialog, and the phone's diff. See Open issues.
- **Checks:** `cargo test` for git and gitlines, with a new test in each.
- **Video (issues 1 and 2):** /Users/gug007/Movies/explaincast/fq-git-01-renames/fq-git-01-renames.mp4

### 2. Committing a rename leaves the old file behind: fixed
- **Symptom:** the commit adds the new name, but the old file stays in the repo and shows as an uncommitted delete. Amend did the same.
- **Repro:** commit the rename from issue 1 in the Commit dialog, then run `git ls-files`.
- **Cause:** the commit staged only the ticked paths, which dropped the removal of the old name.
- **Fix:** `src-tauri/src/gitstage.rs`, with the rename lookup shared in `gitdiscards.rs`
- **Checks:** `gitstage_tests.rs`, one new test.
- **Video:** the same as issue 1.

### 3. AI branch names and Auto Create PR fail when all the work is new files: fixed
- **Symptom:** "no changes to summarize". Auto Create PR stops at its first step, also from the phone.
- **Repro:** add one new file and change nothing else, then New branch → Generate with AI.
- **Cause:** the text sent to the AI came from `git diff HEAD`, which leaves out untracked files.
- **Fix:** `src-tauri/src/aigen.rs`
- **Checks:** one new `cargo test` in the same file.
- **Video:** /Users/gug007/Movies/explaincast/fq-git-03-branch-name-new-files/fq-git-03-branch-name-new-files.mp4

### 4. GitHub notes show as plain text in the Markdown preview: fixed
- **Symptom:** `> [!NOTE]` shows up as an ordinary quote with the brackets in it.
- **Repro:** open a `.md` file with a `> [!NOTE]` block in the Files tab.
- **Cause:** the Files preview never ran lpm's own note renderer, and its sanitizer would have removed the result.
- **Fix:** `src/components/files/FilesMarkdownPreview.tsx`
- **Checks:** `FilesMarkdownPreview.test.tsx`, two new tests that fail without the fix.
- **Video:** /Users/gug007/Movies/explaincast/fq-git-04-markdown-notes/fq-git-04-markdown-notes.mp4

### 5. No CI alert for up to 10 minutes after Keep fixing until green ends: fixed
- **Symptom:** your own push fails CI and the footer turns red, but there is no toast, no phone push and no `ci_failed` automation.
- **Repro:** let Keep fixing until green finish, then push a commit that fails.
- **Cause:** an ended run is kept for 10 minutes for display, and it went on silencing every push to the branch.
- **Fix:** `src-tauri/src/ci_fix_loop.rs`, `ci_fix_loop_rules.rs`, `ci_watch.rs`. An ended run is now quiet only about the pushes it followed.
- **Checks:** `ci_fix_loop_tests.rs`, one new test.
- **Video:** /Users/gug007/Movies/explaincast/fq-git-05-ci-alert/fq-git-05-ci-alert.mp4

### 6. Unsaved AI rules are lost when you leave the page: fixed
- **Symptom:** type a rule, open another Settings page, come back: the text is gone and the page says Saved.
- **Repro:** Settings → Git → Commit instructions. Branch names, pull requests and the per-project versions did the same.
- **Cause:** these editors didn't use the draft store that the other config editors use.
- **Fix:** `src/components/InstructionsEditor.tsx`, `PRInstructionsForm.tsx`, and the six editors that use them
- **Checks:** new `InstructionsEditorDrafts.test.tsx`.
- **Video:** /Users/gug007/Movies/explaincast/fq-git-06-ai-rules-draft/fq-git-06-ai-rules-draft.mp4

### 7. Merge conflicts: abort doesn't ask, and some files have the wrong label: fixed
- **Symptom:** one click on Abort merge throws away everything resolved so far. Pictures and files deleted on one side say "no markers left", as if they were nearly done.
- **Repro:** merge a branch that deletes a file you changed and also changes the same image.
- **Cause:** the desktop had no confirmation (the phone did), and the label only counted conflict marks.
- **Fix:** `src-tauri/src/gitresolve.rs`, `src/mergeConflicts.ts`, `src/components/MergeConflictsPanel.tsx`. lpm Link shows the same labels: `GitConflictTypes.swift` on iOS; `GitConflicts.kt`, `MergeConflictRow.kt` and `strings.xml` on Android; and `mobile/PROTOCOL.md`.
- **Checks:** new cases in `gitresolve_tests.rs`, `mergeConflicts.test.ts`, `MergeConflictsPanel.test.tsx` and Android's `MergeConflictsCardTest.kt`.
- **Video:** /Users/gug007/Movies/explaincast/fq-git-07-merge-conflicts/fq-git-07-merge-conflicts.mp4

### 8. The editor shows old text when a formatter runs right after a save: fixed
- **Symptom:** the file on disk is formatted, but the editor keeps the old text until something else changes the file.
- **Repro:** press ⌘S in the Files tab with a format-on-save watcher running.
- **Cause:** lpm ignored every change to a file for 2.5 seconds after saving it, so that it wouldn't react to its own save.
- **Fix:** `src/components/files/useFileBuffer.ts`. It now compares the text instead of the time.
- **Checks:** new `useFileBuffer.test.tsx`, which fails without the fix.
- **Video:** /Users/gug007/Movies/explaincast/fq-git-08-editor-after-save/fq-git-08-editor-after-save.mp4

### 9. An open image or PDF takes ⌘+, ⌘− and ⌘0 from the whole app: fixed
- **Symptom:** with an image left open in any project's Files tab, the terminal text size can't be changed anywhere. Pinch and ⌘-scroll did nothing on the image itself.
- **Repro:** open an image in one project, switch to a terminal in another, press ⌘+ six times: 12 → 12. Fixed: 12 → 18.
- **Cause:** the preview stays loaded while its tab is hidden, and it kept listening for the zoom keys. Its zoom area was never connected.
- **Fix:** `src/components/imagePreview.ts`, `pdfPreview.ts`, `files/FilesEditor.tsx`, `files/FilesPane.tsx`
- **Checks:** new `FilesEditorZoom.test.tsx`, which fails without the fix. The image was checked in the app, the PDF only in tests.
- **Video:** /Users/gug007/Movies/explaincast/fq-git-09-image-zoom/fq-git-09-image-zoom.mp4

### 10. Open in Terminal or iTerm goes to the home folder when the path has a space: fixed
- **Symptom:** `cd` fails and the window stays in the home folder. A `;` in a folder name would also run what follows it as a command.
- **Repro:** Files tab, a file in a folder named `My Shop`, Open → Terminal.
- **Cause:** the path was sent to the shell without quotes.
- **Fix:** `src-tauri/src/openin_macos.rs`
- **Checks:** one new `cargo test`. In the app, the line lpm sends to Terminal was recorded and run in zsh. The real Terminal and iTerm were not opened; iTerm gets the same line.
- **Video:** /Users/gug007/Movies/explaincast/fq-git-10-open-terminal/fq-git-10-open-terminal.mp4

### 11. The ▶ arrow in the Commit dialog does nothing: fixed
- **Symptom:** the arrow looks like a button, but only the file's name opens the diff.
- **Repro:** open the Commit dialog and click ▶ on a file row.
- **Cause:** it was a plain drawing with no click handler.
- **Fix:** `src/components/ChangedFilesTree.tsx`. It is now a labelled button.
- **Checks:** new `ChangedFilesTree.test.tsx`.
- **Video:** /Users/gug007/Movies/explaincast/fq-git-11-commit-arrow/fq-git-11-commit-arrow.mp4

## Features tested

| Feature | Result | What was covered |
| --- | --- | --- |
| Review every change | Pass after fix 1 | Edited, new, deleted, renamed, binary, huge and unicode-named files; split, unified and wrap; Uncommitted and Branch; live refresh; edit and save; outside-change banner; discard and Undo |
| AI commit messages | Pass | Generate, failure toast, Auto Commit, Auto Commit and Push |
| Auto Create PR | Pass after fix 3 | Branch, commit, push and PR, from edits and from new files only |
| Commit dialog | Pass after fixes 2 and 11 | Picking files, folder groups (146 files), file and folder discard, Undo, amend, kept draft, a failing hook, Commit without hooks |
| Pull request dialog | Pass | Draft, base branch, AI title and body |
| PR status in the footer | Pass | Open and merged |
| CI checks in the footer | Pass | Running, failed, passed; re-run failed jobs; Fix with Claude |
| CI alerts | Pass after fix 5 | Toast with Fix with Claude, Open, Copy error |
| Keep fixing until green | Pass | Two full runs with the stand-in agent |
| GitHub and GitLab | Pass | Stand-ins for both CLIs |
| Merge pull requests | Pass | Merge, squash, rebase; when checks pass; bypass; branch deletion |
| Branch switcher | Pass | Create, switch, remote checkout, rename, delete, remove from list |
| Merge with AI conflict help | Pass after fix 7 | Ours, theirs, mark resolved, AI, continue, abort |
| Sync, publish, pull, push | Pass | Merge and rebase pulls, autostash, publish, force-with-lease |
| Your rules for AI git text | Pass after fix 6 | Global and per-project rules reach the prompt; a project's rules replace the global ones |
| Git from the sidebar | Pass | Push, fetch, pull, commit, switch, create PR, discard all, history and restore, without leaving the open project |
| Files tab | Pass after fix 8 | ⌘⇧E, ⌘P, ⌘S, Git colours, outside edits, deleted and restored files |
| Markdown, image and video preview | Pass after fixes 4 and 9 | Markdown, images and video |
| Open at the exact line | Pass after fix 10 | Checked in code and tests for every editor; the editors were not opened |
| Always current | Pass | Branch switches, edits and commits made outside lpm |

## Open issues

A later code review found three gaps next to these fixes. I left them alone because each one changes behavior and needs a decision:

- **Renames in the Commit dialog's inline diff and on the phone (next to issue 1):** the line count now says +1, but the diff that opens still shows the whole file as added. Both use `git_diff` and `git_diffs`, which ask Git about the new name only. Fixing it there also changes the check for secrets before a commit, which would stop warning about a file renamed to `.env`, and leaves a pure rename with an empty diff.
- **Zoom keys in the docked file viewer (next to issue 9):** an image or PDF in `FileViewer` still takes ⌘+, ⌘− and ⌘0 while it is docked or minimized beside a terminal. Turning it off there would also turn off pinch zoom on the docked image.
- **A cancelled Keep fixing run (next to issue 5):** it sends no alert of its own, but for up to 10 minutes it still silences CI for the pushes made while it ran.

These small things are not fixed either:

- Renaming a branch to a name with spaces shows Git's raw error. Creating one turns the spaces into dashes.
- The Commit dialog's footer wraps when "Instructions: Project (custom)" is shown.
- A project's empty rules box shows the built-in default as its hint, even when the project uses your global rules.
- Discarding an untracked folder leaves its empty folders behind.
- "Pull with autostash" doesn't say that the pull also rebases.
- A change to a file's permissions only shows an identical diff with no note.
- Undo after discarding a staged rename brings it back as an add plus a delete.
- The CI menu shows the commit ID in capitals.
- The footer can briefly show an old "3 running" when you switch back to a project.

## Not tested

- **A project on a paired computer:** the second test app was not set up in this run.
- **Copy path, Copy link and Copy branch name:** they write to the real clipboard.
- **Opening real editors, Terminal and iTerm:** see "Open at the exact line" and issue 10.
- **The full iOS build:** another QA area held the simulator. The changed Swift file compiles on its own and gives the right labels.
- **Real `gh`, `glab` and AI models:** only stand-ins were used, so nothing was posted or billed.

## Checks

- `npx tsc --noEmit`: clean.
- `vitest` on every touched area and the demo: 52 files, 360 tests, all pass.
- `cargo test` for git, gitlines, gitstage, gitresolve, aigen, ci_fix_loop, ci_watch and openin: all pass.
- Windows `cargo check`: no errors. Its one warning is also in `main`.
- Headless Linux `cargo check` in Lima: no errors.
- Android `:feature:git` conflict tests: pass.

## One slip

Early in the run, a click on a merged PR's link opened a github.com page that doesn't exist (404) in the default browser. Nothing was sent. The stand-in used local addresses after that.
