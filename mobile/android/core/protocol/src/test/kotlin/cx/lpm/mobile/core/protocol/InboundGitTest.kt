package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AIRetried
import cx.lpm.mobile.core.model.AIRetry
import cx.lpm.mobile.core.model.CiCheck
import cx.lpm.mobile.core.model.GitAutoKind
import cx.lpm.mobile.core.model.GitAutoRun
import cx.lpm.mobile.core.model.GitAutoStep
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.GitBranchPull
import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.model.GitMergeMethod
import cx.lpm.mobile.core.model.GitMergeWatch
import cx.lpm.mobile.core.model.OnlyHere
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.core.model.RepoIssueText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class InboundGitTest {
    @Test
    fun gitSnapshot() {
        val f = decode<Inbound.Git>(
            """{ "t": "git", "project": "storefront", "ok": true, "isRepo": true, "branch": "main", "detached": false,
                 "hasUpstream": true, "ahead": 2, "behind": 1, "defaultBranch": "main", "ghCli": true, "canReviewPrs": true,
                 "files": [{ "path": "src/app.ts", "status": "modified", "staged": false, "stamp": "abc" },
                           { "path": "new.txt", "status": "untracked" }],
                 "autoPulled": { "count": 3, "branch": "main", "from": "a1", "to": "b2", "at": 1760000000000 } }"""
        )
        val snap = f.snapshot!!
        assertEquals(2, snap.ahead)
        assertEquals(listOf("src/app.ts", "new.txt"), snap.files.map { it.id })
        assertEquals("3 commits on main", snap.autoPulled!!.summary)
        assertNull(snap.aheadOfDefault)
        assertNull(snap.onlyHere)
        assertTrue(snap.canReviewPrs)
        assertNull(f.error)
        val worktree = decode<Inbound.Git>(
            """{ "t": "git", "project": "storefront-2", "ok": true, "isRepo": true, "branch": "feat/x",
                 "hasUpstream": false, "defaultBranch": "main", "aheadOfDefault": 3,
                 "onlyHere": { "commits": 2, "offHead": 1, "stashes": 3, "head": "abc" } }"""
        )
        assertEquals(3, worktree.snapshot!!.aheadOfDefault)
        assertEquals(
            OnlyHere(2, offHead = 1, stashes = 3, head = "abc"),
            worktree.snapshot.onlyHere
        )
        assertFalse(worktree.snapshot.canReviewPrs)
        val notRepo =
            decode<Inbound.Git>(
                """{ "t": "git", "project": "notes", "ok": true, "isRepo": false }"""
            )
        assertFalse(notRepo.snapshot!!.isRepo)
        assertFalse(notRepo.snapshot.unreadable)
        val broken = decode<Inbound.Git>(
            """{ "t": "git", "project": "a", "ok": true, "isRepo": false, "unreadable": true }"""
        )
        assertTrue(broken.snapshot!!.unreadable)
        assertEquals(
            Inbound.Git("x", null, "Couldn't read the repository."),
            Inbound.parse("""{ "t": "git", "project": "x", "isRepo": true }""")
        )
    }

    @Test
    fun gitDiff() {
        assertEquals(
            Inbound.GitDiff(
                "a",
                "src/app.ts",
                "@@ -1 +1 @@",
                binary = false,
                truncated = true,
                error = null
            ),
            Inbound.parse(
                """{ "t": "gitDiff", "project": "a", "path": "src/app.ts", "ok": true, "diff": "@@ -1 +1 @@",
                     "binary": false, "truncated": true }"""
            )
        )
        assertEquals(
            "Couldn't load the diff.",
            decode<Inbound.GitDiff>("""{ "t": "gitDiff", "project": "a" }""").error
        )
    }

    @Test
    fun gitDiffs() {
        val f = decode<Inbound.GitDiffs>(
            """{ "t": "gitDiffs", "project": "a", "ok": true, "files": [
                 { "path": "a.ts", "diff": "@@", "binary": false, "truncated": false },
                 { "path": "logo.png", "error": "binary file" }] }"""
        )
        assertEquals(GitDiffResult("@@", binary = false, truncated = false), f.entries[0].result)
        assertEquals("binary file", f.entries[1].error)
        assertNull(f.entries[1].result)
        val failed =
            decode<Inbound.GitDiffs>(
                """{ "t": "gitDiffs", "project": "a", "files": [{ "path": "a.ts" }] }"""
            )
        assertTrue(failed.entries.isEmpty())
        assertEquals("Couldn't load the diffs.", failed.error)
    }

    @Test
    fun simpleReplies() {
        val replies = mapOf(
            "gitCommit" to "Couldn't commit.",
            "gitPush" to "Couldn't push.",
            "gitPull" to "Couldn't pull.",
            "gitFetch" to "Couldn't fetch.",
            "gitAutoPullUndo" to "Couldn't undo the auto pull.",
            "gitCheckout" to "Couldn't switch branch.",
            "gitCreateBranch" to "Couldn't create the branch.",
            "gitDiscardAll" to "Couldn't discard changes.",
            "gitRestoreDiscarded" to "Couldn't restore the changes."
        )
        for ((t, fallback) in replies) {
            val ok = Inbound.parse("""{ "t": "$t", "project": "a", "ok": true }""")
            val failed = Inbound.parse("""{ "t": "$t", "project": "a", "ok": false }""")
            val custom = Inbound.parse(
                """{ "t": "$t", "project": "a", "ok": false, "error": "rejected" }"""
            )
            assertEquals(
                t,
                listOf(null, fallback, "rejected"),
                listOf(ok, failed, custom).map(::errorOf)
            )
        }
        assertEquals(
            Inbound.GitCommit("a", null),
            Inbound.parse("""{ "t": "gitCommit", "project": "a", "ok": true }""")
        )
        assertEquals(
            Inbound.GitPush("a", "Couldn't push."),
            Inbound.parse("""{ "t": "gitPush", "project": "a" }""")
        )
        assertEquals(
            Inbound.GitPull("a", null),
            Inbound.parse("""{ "t": "gitPull", "project": "a", "ok": true }""")
        )
        assertEquals(
            Inbound.GitFetch("a", null),
            Inbound.parse("""{ "t": "gitFetch", "project": "a", "ok": true }""")
        )
        assertEquals(
            Inbound.GitAutoPullUndo("a", null),
            Inbound.parse("""{ "t": "gitAutoPullUndo", "project": "a", "ok": true }""")
        )
        assertEquals(
            Inbound.GitCheckout("a", null),
            Inbound.parse("""{ "t": "gitCheckout", "project": "a", "ok": true }""")
        )
        assertEquals(
            Inbound.GitCreateBranch("a", null),
            Inbound.parse("""{ "t": "gitCreateBranch", "project": "a", "ok": true }""")
        )
        assertEquals(
            Inbound.GitDiscardAll("a", null),
            Inbound.parse("""{ "t": "gitDiscardAll", "project": "a", "ok": true }""")
        )
    }

    private fun errorOf(frame: Inbound?): String? = when (frame) {
        is Inbound.GitCommit -> frame.error
        is Inbound.GitPush -> frame.error
        is Inbound.GitPull -> frame.error
        is Inbound.GitFetch -> frame.error
        is Inbound.GitAutoPullUndo -> frame.error
        is Inbound.GitCheckout -> frame.error
        is Inbound.GitCreateBranch -> frame.error
        is Inbound.GitDiscardAll -> frame.error
        is Inbound.GitRestoreDiscarded -> frame.error
        else -> "unexpected $frame"
    }

    @Test
    fun discardNamesTheCopyItKept() {
        assertEquals(
            Inbound.GitDiscardAll("a", null, undo = "1792089000"),
            Inbound.parse(
                """{ "t": "gitDiscardAll", "project": "a", "ok": true, "undo": "1792089000" }"""
            )
        )
        for (undo in listOf("null", "\"\"")) {
            assertEquals(
                Inbound.GitDiscardAll("a", null),
                Inbound.parse(
                    """{ "t": "gitDiscardAll", "project": "a", "ok": true, "undo": $undo }"""
                )
            )
        }
        assertEquals(
            Inbound.GitRestoreDiscarded("a", null),
            Inbound.parse("""{ "t": "gitRestoreDiscarded", "project": "a", "ok": true }""")
        )
    }

    @Test
    fun discardOfOneFileEchoesItsPathsAndNamesTheCopy() {
        assertEquals(
            Inbound.GitDiscardFiles("a", listOf("src/app.ts"), undo = "discard-3", error = null),
            Inbound.parse(
                """{ "t": "gitDiscardFiles", "project": "a", "paths": ["src/app.ts"], "ok": true,
                     "undo": "discard-3" }"""
            )
        )
        assertEquals(
            Inbound.GitDiscardFiles("a", listOf("x.md"), undo = null, error = null),
            Inbound.parse(
                """{ "t": "gitDiscardFiles", "project": "a", "paths": ["x.md"], "ok": true, "undo": "" }"""
            )
        )
        assertEquals(
            Inbound.GitDiscardFiles(
                "a",
                emptyList(),
                undo = null,
                error = "Couldn't discard the changes."
            ),
            Inbound.parse("""{ "t": "gitDiscardFiles", "project": "a", "ok": false }""")
        )
        assertEquals(
            Inbound.GitDiscardFiles(
                "a",
                listOf("x.md"),
                undo = null,
                error = "Not a git repository."
            ),
            Inbound.parse(
                """{ "t": "gitDiscardFiles", "project": "a", "paths": ["x.md"], "ok": false,
                     "error": "Not a git repository." }"""
            )
        )
    }

    @Test
    fun aiDrafts() {
        assertEquals(
            Inbound.GitGenMessage("a", "Fix the login redirect", null),
            Inbound.parse(
                """{ "t": "gitGenMessage", "project": "a", "ok": true, "message": "Fix the login redirect" }"""
            )
        )
        assertEquals(
            Inbound.GitGenMessage("a", "", null),
            Inbound.parse("""{ "t": "gitGenMessage", "project": "a", "ok": true }""")
        )
        assertEquals(
            Inbound.GitGenMessage("a", null, "Couldn't generate a message."),
            Inbound.parse("""{ "t": "gitGenMessage", "project": "a", "message": "x" }""")
        )
        assertEquals(
            Inbound.GitGenPr("a", "Login fix", "Fixes #12", null),
            Inbound.parse(
                """{ "t": "gitGenPr", "project": "a", "ok": true, "title": "Login fix", "body": "Fixes #12" }"""
            )
        )
        assertEquals(
            Inbound.GitGenPr("a", null, null, "Couldn't draft the pull request."),
            Inbound.parse("""{ "t": "gitGenPr", "project": "a", "ok": false }""")
        )
        assertEquals(
            Inbound.GitGenPr(
                "a",
                "Login fix",
                "Fixes #12",
                null,
                retried = AIRetried("Codex", onAccount = false)
            ),
            Inbound.parse(
                """{ "t": "gitGenPr", "project": "a", "ok": true, "title": "Login fix", "body": "Fixes #12",
                     "retried": { "from": "Main login", "agent": "codex" } }"""
            )
        )
        assertEquals(
            Inbound.GitCreatePr("a", "https://github.com/o/r/pull/12", null),
            Inbound.parse(
                """{ "t": "gitCreatePr", "project": "a", "ok": true, "url": "https://github.com/o/r/pull/12" }"""
            )
        )
        assertEquals(
            Inbound.GitCreatePr("a", null, "Couldn't create the pull request."),
            Inbound.parse("""{ "t": "gitCreatePr", "project": "a" }""")
        )
    }

    @Test
    fun gitBranches() {
        val f = decode<Inbound.GitBranches>(
            """{ "t": "gitBranches", "project": "a", "ok": true, "current": "main",
                 "branches": [{ "name": "main", "committerDate": "2 days ago" }, { "name": "feat", "remote": "origin" }] }"""
        )
        assertEquals("main", f.current)
        assertEquals(GitBranch("feat", "", "origin"), f.branches[1])
        assertEquals(
            GitBranch("main", "1792000000", "", behind = 3),
            decode<Inbound.GitBranches>(
                """{ "t": "gitBranches", "project": "a", "ok": true, "current": "main",
                     "branches": [{ "name": "main", "committerDate": 1792000000, "behind": 3 }] }"""
            ).branches.single()
        )
        val failed =
            decode<Inbound.GitBranches>(
                """{ "t": "gitBranches", "project": "a", "current": "main" }"""
            )
        assertEquals("main", failed.current)
        assertTrue(failed.branches.isEmpty())
        assertEquals("Couldn't list branches.", failed.error)
    }

    @Test
    fun gitChanged() {
        assertEquals(
            Inbound.GitChanged("a"),
            Inbound.parse("""{ "t": "git-changed", "project": "a" }""")
        )
    }

    @Test
    fun gitIssues() {
        assertEquals(
            RepoIssuesReply(
                "a",
                listOf(
                    RepoIssue(45, "Cart badge", listOf("bug"), "p", "45-cart-badge", "https://x/45")
                ),
                reqId = "l1"
            ),
            Inbound.parse(
                """{ "t": "gitIssues", "project": "a", "ok": true, "reqId": "l1", "issues": [
                     { "number": 45, "title": "Cart badge", "url": "https://x/45", "author": "p",
                       "labels": ["bug"], "branch": "45-cart-badge" }, { "title": "no number" }] }"""
            )
        )
        assertEquals(
            RepoIssuesReply("a", null, error = "no gh"),
            Inbound.parse("""{ "t": "gitIssues", "project": "a", "ok": false, "error": "no gh" }""")
        )
        assertEquals(
            RepoIssuesReply("a", null, error = "Couldn't read the issues."),
            Inbound.parse("""{ "t": "gitIssues", "project": "a", "ok": false }""")
        )
    }

    @Test
    fun gitIssue() {
        assertEquals(
            RepoIssueReply("r1", RepoIssueText("Issue #45:", "Work on it"), null),
            Inbound.parse(
                """{ "t": "gitIssue", "project": "a", "number": 45, "reqId": "r1", "ok": true,
                     "issue": { "number": 45, "mention": "Issue #45:", "prompt": "Work on it" } }"""
            )
        )
        assertEquals(
            RepoIssueReply("r2", null, "Couldn't read the issue."),
            Inbound.parse("""{ "t": "gitIssue", "project": "a", "number": 45, "reqId": "r2" }""")
        )
    }

    @Test
    fun startFromIssue() {
        assertEquals(
            IssueStartReply("s1", "storefront-2", null),
            Inbound.parse(
                """{ "t": "startFromIssue", "number": 45, "reqId": "s1", "ok": true,
                     "project": "storefront-2" }"""
            )
        )
        assertEquals(
            IssueStartReply("s2", null, "There's no issue #9 in this repository."),
            Inbound.parse(
                """{ "t": "startFromIssue", "number": 9, "reqId": "s2", "ok": false,
                     "error": "There's no issue #9 in this repository." }"""
            )
        )
        assertEquals(
            IssueStartReply("s3", null, "Couldn't start the agent."),
            Inbound.parse("""{ "t": "startFromIssue", "number": 9, "reqId": "s3" }""")
        )
    }

    @Test
    fun gitAuto() {
        val f = decode<Inbound.GitAuto>(
            """{ "t": "gitAuto", "project": "a", "ok": true, "run": { "runId": 3, "nonce": "N-1", "kind": "pr",
                 "phase": "running", "canceling": false, "rebased": false,
                 "steps": [{ "id": "branch", "status": "done", "detail": "feat/login" }, { "id": "commit", "status": "running" },
                           { "id": "push", "status": "pending" }, { "id": "pr", "status": "pending" }] } }"""
        )
        val run = f.run!!
        assertEquals(GitAutoKind.Pr, run.kind)
        assertEquals(GitAutoRun.Phase.Running, run.phase)
        assertEquals(GitAutoStep("branch", GitAutoStep.Status.Done, "feat/login"), run.steps[0])
        assertEquals(
            Inbound.GitAuto("a", null, null),
            Inbound.parse("""{ "t": "gitAuto", "project": "a", "ok": true, "run": null }""")
        )
        assertNull(
            decode<Inbound.GitAuto>(
                """{ "t": "gitAuto", "project": "a", "ok": true, "run": { "kind": "x", "phase": "done" } }"""
            ).run
        )
        assertEquals(
            Inbound.GitAuto("a", null, "Couldn't start."),
            Inbound.parse("""{ "t": "gitAuto", "project": "a", "ok": false }""")
        )
    }

    @Test
    fun gitAutoSwitchBase() {
        assertEquals(
            Inbound.GitAutoSwitchBase("a", "main", null, "Couldn't fast-forward"),
            Inbound.parse(
                """{ "t": "gitAutoSwitchBase", "project": "a", "ok": true, "base": "main", "pullError": "Couldn't fast-forward" }"""
            )
        )
        assertEquals(
            Inbound.GitAutoSwitchBase("a", "", "Couldn't switch branch.", null),
            Inbound.parse("""{ "t": "gitAutoSwitchBase", "project": "a", "ok": false }""")
        )
    }

    @Test
    fun gitCommitChecks() {
        val frame = Inbound.parse(
            """{ "t": "gitCommitChecks", "project": "a", "ok": true, "commits": [
                { "sha": "aaa", "state": "pass" },
                { "sha": "bbb", "state": "fail" },
                { "sha": "ccc", "state": "pending" },
                { "sha": "ddd", "state": "something new" },
                { "state": "pass" }
            ] }"""
        )
        assertEquals(
            Inbound.GitCommitChecks(
                "a",
                mapOf(
                    "aaa" to CiCheck.State.PASS,
                    "bbb" to CiCheck.State.FAIL,
                    "ccc" to CiCheck.State.PENDING
                )
            ),
            frame
        )
        assertEquals(
            Inbound.GitCommitChecks("a", emptyMap()),
            Inbound.parse("""{ "t": "gitCommitChecks", "project": "a", "ok": false }""")
        )
    }

    @Test
    fun gitMergePr() {
        assertEquals(
            Inbound.GitMergePr("a", 42, deletedBranch = true, error = null),
            Inbound.parse(
                """{ "t": "gitMergePr", "project": "a", "ok": true, "number": 42, "deletedBranch": true }"""
            )
        )
        assertEquals(
            Inbound.GitMergePr(
                "a",
                0,
                deletedBranch = false,
                error = "Couldn't merge the pull request."
            ),
            Inbound.parse("""{ "t": "gitMergePr", "project": "a", "ok": false }""")
        )
        assertEquals(
            Inbound.GitMergePr("a", 42, deletedBranch = false, error = "Head moved"),
            Inbound.parse(
                """{ "t": "gitMergePr", "project": "a", "ok": false, "number": 42, "error": "Head moved" }"""
            )
        )
    }

    @Test
    fun gitMergeWhenReady() {
        assertEquals(
            Inbound.GitMergeWhenReady("a", cancel = false, error = null),
            Inbound.parse("""{ "t": "gitMergePrWhenReady", "project": "a", "ok": true }""")
        )
        assertEquals(
            Inbound.GitMergeWhenReady("a", cancel = false, error = "Couldn't set up the merge."),
            Inbound.parse("""{ "t": "gitMergePrWhenReady", "project": "a", "ok": false }""")
        )
        assertEquals(
            Inbound.GitMergeWhenReady("a", cancel = true, error = "Couldn't stop the merge."),
            Inbound.parse("""{ "t": "gitMergePrCancel", "project": "a", "ok": false }""")
        )
        assertEquals(
            Inbound.GitMergeWhenReady("a", cancel = true, error = "Nothing armed"),
            Inbound.parse(
                """{ "t": "gitMergePrCancel", "project": "a", "ok": false, "error": "Nothing armed" }"""
            )
        )
    }

    @Test
    fun gitMergeWatch() {
        val f = decode<Inbound.GitMergeWatch>(
            """{ "t": "gitMergeWatch", "project": "a", "watch": { "path": "/p", "number": 42,
                 "title": "Checkout", "method": "rebase", "deleteBranch": true, "bypass": true,
                 "state": "stopped", "reason": "A check failed.", "deletedBranch": false } }"""
        )
        assertEquals("a", f.project)
        assertEquals(
            GitMergeWatch(
                42,
                "Checkout",
                GitMergeMethod.REBASE,
                deleteBranch = true,
                bypass = true,
                state = "stopped",
                reason = "A check failed."
            ),
            f.watch
        )
        assertNull(
            decode<Inbound.GitMergeWatch>("""{ "t": "gitMergeWatch", "project": "a" }""").watch
        )
    }

    @Test
    fun gitChecksPullRequestMerge() {
        val f = decode<Inbound.GitChecks>(
            """{ "t": "gitChecks", "project": "a", "ok": true, "branch": "feat/x", "commit": null,
                 "pr": { "number": 42, "url": "u", "title": "T", "isDraft": true, "checks": [],
                   "merge": { "mergeable": "MERGEABLE", "state": "CLEAN", "review": "APPROVED",
                     "head": "abc", "methods": ["rebase"], "deletesBranch": true } } }"""
        )
        val checks = f.checks!!
        val pr = checks.pr!!
        assertTrue(pr.isDraft)
        assertEquals(listOf(GitMergeMethod.REBASE), pr.merge!!.methods)
        assertTrue(pr.merge!!.deletesBranch)
        assertFalse(pr.merge!!.canBypass)
        assertNull(checks.mergeWatch)
    }

    @Test
    fun gitChecksCarriesBypassAndAnArmedWatch() {
        val f = decode<Inbound.GitChecks>(
            """{ "t": "gitChecks", "project": "a", "ok": true, "branch": "feat/x", "commit": null,
                 "mergeWatch": { "path": "/p", "number": 42, "title": "T", "method": "squash",
                   "deleteBranch": false, "bypass": false, "state": "waiting", "deletedBranch": false },
                 "pr": { "number": 42, "url": "u", "title": "T", "checks": [],
                   "merge": { "state": "BLOCKED", "canBypass": true, "base": "main" } } }"""
        )
        val checks = f.checks!!
        assertTrue(checks.pr!!.merge!!.bypassable)
        assertEquals("main", checks.pr!!.merge!!.baseName)
        assertEquals(42, checks.mergeWatch!!.number)
        assertTrue(checks.mergeWatch!!.waiting)
    }

    @Test
    fun ciFixLoop() {
        val f = decode<Inbound.CiFixLoop>(
            """{ "t": "ciFixLoop", "project": "a", "ok": true, "loop": { "project": "a",
                 "agent": "Claude Code", "branch": "feat/x", "round": 2, "maxRounds": 3,
                 "state": "watching", "sha": "7c41e2a",
                 "detail": "Claude Code pushed 7c41e2a · watching the new run", "progress": 0.55 } }"""
        )
        val loop = f.loop!!
        assertTrue(loop.running)
        assertEquals("Round 2 of 3", loop.roundLabel)
        assertEquals("Nothing has failed", loop.copy(round = 0).roundLabel)
        assertEquals(0.55, loop.progress, 0.0001)
        assertNull(f.error)
        assertEquals(
            Inbound.CiFixLoop("a", null, "Couldn't keep fixing until green."),
            Inbound.parse("""{ "t": "ciFixLoop", "project": "a", "ok": false }""")
        )
        val checks = decode<Inbound.GitChecks>(
            """{ "t": "gitChecks", "project": "a", "ok": true, "branch": "feat/x", "pr": null,
                 "commit": { "sha": "4b8e2f1c", "title": "T", "url": "u", "checks": [] },
                 "fixPrompt": "Fix it.", "fixLoopPrompt": "Fix it. Then push.",
                 "fixLoop": { "project": "a", "state": "passed", "round": 2,
                   "detail": "CI passed after 2 rounds" } }"""
        ).checks!!
        assertEquals("Fix it. Then push.", checks.fixLoopPrompt)
        assertFalse(checks.fixLoop!!.running)
    }

    @Test
    fun gitHistory() {
        val f = decode<Inbound.GitHistory>(
            """{ "t": "gitHistory", "project": "a", "skip": 100, "ok": true, "hasMore": true,
                 "commits": [{ "hash": "a1f3c9e5b2", "subject": "Two-step checkout", "author": "Alex Kim",
                   "time": 1760000000, "parents": 2, "unpushed": true,
                   "body": "Split it.\n\nCo-authored-by: Claude Opus 5.5 <noreply@anthropic.com>",
                   "coAuthors": ["Claude Opus 5.5 <noreply@anthropic.com>"] }] }"""
        )
        assertEquals(100, f.skip)
        val page = f.page!!
        assertTrue(page.hasMore)
        val commit = page.commits.single()
        assertEquals("a1f3c9e", commit.short)
        assertEquals(1_760_000_000L, commit.time)
        assertTrue(commit.isMerge)
        assertEquals("claude", commit.agent)
        assertEquals(listOf("Claude Opus 5.5"), commit.coAuthorNames)
        assertEquals("Split it.", commit.message)
        assertEquals(
            "Two-step checkout\n\nSplit it.\n\nCo-authored-by: Claude Opus 5.5 <noreply@anthropic.com>",
            commit.fullMessage
        )
        assertEquals("Two-step checkout", commit.copy(body = "").fullMessage)
        assertEquals(
            Inbound.GitHistory("a", 0, null, "Couldn't load the history."),
            Inbound.parse("""{ "t": "gitHistory", "project": "a", "ok": false }""")
        )
    }

    @Test
    fun gitHistorySearch() {
        val f = decode<Inbound.GitHistorySearch>(
            """{ "t": "gitHistorySearch", "project": "a", "query": "cart badge", "ok": true,
                 "hasMore": true, "commits": [{ "hash": "a1f3c9e5b2", "subject": "Fix cart badge" }] }"""
        )
        assertEquals("cart badge", f.query)
        val page = f.page!!
        assertEquals("Fix cart badge", page.commits.single().subject)
        assertTrue(page.hasMore)
        assertEquals(
            Inbound.GitHistorySearch("a", "cart", null, "Couldn't search the history."),
            Inbound.parse(
                """{ "t": "gitHistorySearch", "project": "a", "query": "cart", "ok": false }"""
            )
        )
    }

    @Test
    fun gitBranchPulls() {
        val pulls = decode<Inbound.GitBranchPulls>(
            """{ "t": "gitBranchPulls", "project": "a", "ok": true, "pulls": [
                 { "branch": "feat/x", "number": 42, "url": "https://github.com/a/b/pull/42",
                   "title": "Two steps", "isDraft": true, "state": "OPEN", "others": [31, 7] },
                 { "number": 1 }] }"""
        ).pulls!!.single()
        assertEquals("feat/x", pulls.branch)
        assertEquals(GitBranchPull.State.Draft, pulls.state)
        assertEquals("Draft pull request #42: Two steps (also #31, #7)", pulls.spoken)
        assertEquals(
            Inbound.GitBranchPulls("a", null),
            Inbound.parse("""{ "t": "gitBranchPulls", "project": "a", "ok": false }""")
        )
    }

    @Test
    fun gitCommitFilesAndPatch() {
        val files = decode<Inbound.GitCommitFiles>(
            """{ "t": "gitCommitFiles", "project": "a", "hash": "abc", "ok": true, "files": [
                 { "path": "app/cart/page.tsx", "oldPath": "app/cart.tsx", "status": "renamed", "added": 3, "removed": 1 },
                 { "path": "icon.png", "oldPath": null, "status": "added", "added": null, "removed": null }] }"""
        ).files!!
        assertEquals("app/cart.tsx", files[0].oldPath)
        assertEquals("page.tsx", files[0].name)
        assertEquals("app/cart", files[0].directory)
        assertTrue(files[1].isBinary)
        assertEquals("", files[1].directory)
        assertEquals(
            Inbound.GitCommitFiles("a", "x", null, "x is not a commit"),
            Inbound.parse(
                """{ "t": "gitCommitFiles", "project": "a", "hash": "x", "ok": false, "error": "x is not a commit" }"""
            )
        )
        assertEquals(
            Inbound.GitCommitPatch("a", "abc", "b.ts", GitDiffResult("@@", false, true), null),
            Inbound.parse(
                """{ "t": "gitCommitPatch", "project": "a", "hash": "abc", "path": "b.ts", "ok": true, "diff": "@@", "truncated": true }"""
            )
        )
        assertEquals(
            "Couldn't load the diff.",
            decode<Inbound.GitCommitPatch>("""{ "t": "gitCommitPatch", "ok": false }""").error
        )
    }

    @Test
    fun aiDraftStoppedAtALimit() {
        val f = decode<Inbound.GitGenMessage>(
            """{ "t": "gitGenMessage", "project": "a", "ok": false,
                 "error": "Main login hit its 5-hour limit. Work has room.",
                 "limit": { "kind": "limit", "account": "default", "accountLabel": "Main login",
                            "window": "fiveHour", "resetsAt": 0,
                            "offer": { "account": "work", "label": "Work", "fiveHour": 18, "near": false } },
                 "agents": ["codex", "gemini"] }"""
        )
        assertNull(f.message)
        assertEquals("Main login hit its 5-hour limit. Work has room.", f.error)
        val limit = f.limit!!
        assertEquals("work", limit.stop.offer?.account)
        assertEquals(listOf("codex", "gemini"), limit.agents)
        val primary = limit.primary("Generate", pinned = false)!!
        assertEquals("Generate on Work", primary.label)
        assertEquals(AIRetry(account = "work", by = "Work"), primary.retry)
        assertEquals("Generate on Work once", limit.primary("Generate", pinned = true)!!.label)
        assertNull(f.retried)

        val written = decode<Inbound.GitGenMessage>(
            """{ "t": "gitGenMessage", "project": "a", "ok": true, "message": "feat: x",
                 "retried": { "from": "Main login", "account": "work", "label": "Work" } }"""
        )
        assertNull(written.limit)
        assertEquals("Written on Work", written.retried?.text)
    }

    @Test
    fun aiLimitWaysOn() {
        val out = decode<Inbound.GitGenPr>(
            """{ "t": "gitGenPr", "project": "a", "ok": false, "error": "x",
                 "limit": { "kind": "limit", "account": "default", "accountLabel": "Main login", "window": "weekly",
                            "firstFree": { "account": "work", "label": "Work", "resetsAt": 0 } },
                 "agents": ["codex"] }"""
        ).limit!!
        assertEquals("Generate with Codex", out.primary("Generate", pinned = false)?.label)
        val model = decode<Inbound.GitGenPr>(
            """{ "t": "gitGenPr", "project": "a", "ok": false, "error": "x",
                 "limit": { "kind": "model", "account": "default", "accountLabel": "Main login", "model": "Opus" },
                 "agents": [] }"""
        ).limit!!
        assertEquals(
            AIRetry(model = "sonnet", by = "Claude Sonnet"),
            model.primary("Generate", pinned = false)?.retry
        )
        assertEquals(
            "This account still works with other models.",
            model.detail(0.0, pinned = false)
        )
        val hold = decode<Inbound.GitGenPr>(
            """{ "t": "gitGenPr", "project": "a", "ok": false, "error": "x",
                 "limit": { "kind": "hold", "account": "default", "accountLabel": "Main login" } }"""
        ).limit!!
        assertNull(hold.primary("Generate", pinned = false))
    }
}
