package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AIRetry
import cx.lpm.mobile.core.model.AgentLaunch
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.GitMergeMethod
import cx.lpm.mobile.core.model.GitMergeWatch
import cx.lpm.mobile.core.model.IssueStartPlace
import cx.lpm.mobile.core.model.IssueStartRequest
import cx.lpm.mobile.core.model.RepoIssue
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Test

class WireAutomationsGitTest {
    @Test
    fun automationReads() {
        assertFrame("""{ "t": "jobs", "issueEvents": true }""", Wire.jobs())
        assertFrame(
            """{ "t": "jobHistory", "project": "a", "jobId": "j" }""",
            Wire.jobHistory("a", "j")
        )
        assertFrame(
            """{ "t": "jobLiveOutput", "project": "a", "jobId": "j" }""",
            Wire.jobLiveOutput("a", "j")
        )
        assertFrame(
            """{ "t": "jobConfig", "project": "a", "jobId": "j", "source": "global" }""",
            Wire.jobConfig("a", "j", "global")
        )
    }

    @Test
    fun automationRuns() {
        assertFrame("""{ "t": "runJob", "project": "a", "jobId": "j" }""", Wire.runJob("a", "j"))
        assertFrame("""{ "t": "stopJob", "project": "a", "jobId": "j" }""", Wire.stopJob("a", "j"))
        assertFrame(
            """{ "t": "takeOverJob", "project": "a", "jobId": "j" }""",
            Wire.takeOverJob("a", "j")
        )
        assertFrame(
            """{ "t": "continueJobRun", "project": "a", "jobId": "j", "at": 5 }""",
            Wire.continueJobRun("a", "j", 5)
        )
        assertFrame("""{ "t": "pauseJobs", "until": 1700 }""", Wire.pauseJobs(until = 1700))
        assertFrame("""{ "t": "pauseJobs" }""", Wire.pauseJobs(until = null))
        assertFrame(
            """{ "t": "skipJobRun", "project": "a", "jobId": "j", "skip": true, "seen": 1700 }""",
            Wire.skipJobRun("a", "j", skip = true, seen = 1700)
        )
        assertFrame(
            """{ "t": "skipJobRun", "project": "a", "jobId": "j", "skip": false }""",
            Wire.skipJobRun("a", "j", skip = false, seen = null)
        )
        assertFrame(
            """{ "t": "mailPreview", "project": "a", "jobId": "j" }""",
            Wire.mailPreview("a", "j")
        )
        assertFrame("""{ "t": "resumeJobs" }""", Wire.resumeJobs())
        assertFrame(
            """{ "t": "setJobEnabled", "project": "a", "jobId": "j", "enabled": false }""",
            Wire.setJobEnabled("a", "j", enabled = false)
        )
        assertFrame(
            """{ "t": "markJobSeen", "project": "a", "jobId": "j" }""",
            Wire.markJobSeen("a", "j", at = null)
        )
        assertFrame(
            """{ "t": "markJobSeen", "project": "a", "jobId": "j", "at": 1760000000 }""",
            Wire.markJobSeen("a", "j", at = 1_760_000_000)
        )
        assertFrame("""{ "t": "markAllJobsSeen" }""", Wire.markAllJobsSeen())
        assertFrame(
            """{ "t": "sendJobFollowup", "project": "a", "jobId": "j", "at": 1760000000, "message": "Try again",
                 "agent": "claude", "model": "opus", "effort": "high" }""",
            Wire.sendJobFollowup("a", "j", 1_760_000_000, "Try again", "claude", "opus", "high")
        )
    }

    @Test
    fun automationEdits() {
        val job = buildJsonObject {
            put("label", "Nightly")
            put("prompt", "run tests")
        }
        assertFrame(
            """{ "t": "saveJob", "id": "nightly", "source": "project", "project": "a", "job": { "label": "Nightly", "prompt": "run tests" } }""",
            Wire.saveJob("nightly", "project", "a", job)
        )
        assertFrame(
            """{ "t": "deleteJob", "id": "nightly", "source": "global", "project": "", "deleteCopies": true }""",
            Wire.deleteJob("nightly", "global", "", deleteCopies = true)
        )
    }

    @Test
    fun gitReview() {
        assertFrame("""{ "t": "git", "project": "a" }""", Wire.git("a"))
        assertFrame(
            """{ "t": "gitDiff", "project": "a", "path": "x.ts" }""",
            Wire.gitDiff("a", "x.ts")
        )
        assertFrame(
            """{ "t": "gitDiffs", "project": "a", "paths": ["x.ts", "y.ts"] }""",
            Wire.gitDiffs("a", listOf("x.ts", "y.ts"))
        )
        assertFrame(
            """{ "t": "gitCommit", "project": "a", "message": "Fix", "files": ["x.ts"] }""",
            Wire.gitCommit("a", "Fix", listOf("x.ts"))
        )
        assertFrame("""{ "t": "gitPush", "project": "a" }""", Wire.gitPush("a"))
        assertFrame(
            """{ "t": "gitGenMessage", "project": "a", "files": [] }""",
            Wire.gitGenMessage("a", emptyList())
        )
        assertFrame("""{ "t": "gitGenPr", "project": "a" }""", Wire.gitGenPr("a"))
        assertFrame(
            """{ "t": "gitGenMessage", "project": "a", "files": ["x"], "account": "work" }""",
            Wire.gitGenMessage("a", listOf("x"), retry = AIRetry(account = "work", by = "Work"))
        )
        assertFrame(
            """{ "t": "gitGenPr", "project": "a", "agent": "codex" }""",
            Wire.gitGenPr("a", AIRetry(agent = "codex", by = "Codex"))
        )
        assertFrame(
            """{ "t": "gitGenPr", "project": "a", "model": "sonnet" }""",
            Wire.gitGenPr("a", AIRetry(model = "sonnet", by = "Claude Sonnet"))
        )
        assertFrame(
            """{ "t": "gitCreatePr", "project": "a", "title": "Fix", "body": "Body" }""",
            Wire.gitCreatePr("a", "Fix", "Body", draft = false, closeIssue = null)
        )
        assertFrame(
            """{ "t": "gitCreatePr", "project": "a", "title": "Fix", "body": "", "draft": true,
                 "closeIssue": false }""",
            Wire.gitCreatePr("a", "Fix", "", draft = true, closeIssue = false)
        )
        assertFrame("""{ "t": "gitIssues", "project": "a" }""", Wire.gitIssues("a"))
        assertFrame(
            """{ "t": "gitIssues", "project": "a", "fresh": true, "reqId": "l1" }""",
            Wire.gitIssues("a", fresh = true, reqId = "l1")
        )
        assertFrame(
            """{ "t": "startFromIssue", "project": "a", "number": 45, "title": "Cart badge",
                 "agent": "claude", "model": "sonnet", "effort": "high", "prompt": "Fix it",
                 "where": "worktree", "closeIssue": false, "reqId": "s1" }""",
            Wire.startFromIssue(
                IssueStartRequest(
                    project = "a",
                    issue = RepoIssue(45, "Cart badge", emptyList()),
                    launch = AgentLaunch("claude", "sonnet", "high", "Fix it"),
                    place = IssueStartPlace.Worktree,
                    closesIssue = false
                ),
                "s1"
            )
        )
        assertFrame(
            """{ "t": "startFromIssue", "project": "a", "number": 45, "title": "Cart badge",
                 "agent": "claude", "model": "", "effort": "", "prompt": "Fix it",
                 "where": "worktree", "closeIssue": true, "reqId": "s2",
                 "url": "https://github.com/a/b/issues/45", "from": "origin/main" }""",
            Wire.startFromIssue(
                IssueStartRequest(
                    project = "a",
                    issue = RepoIssue(
                        45,
                        "Cart badge",
                        emptyList(),
                        url = "https://github.com/a/b/issues/45"
                    ),
                    launch = AgentLaunch("claude", "", "", "Fix it"),
                    place = IssueStartPlace.Worktree,
                    closesIssue = true,
                    from = GitBranch("main", "", "origin")
                ),
                "s2"
            )
        )
        assertFrame(
            """{ "t": "gitIssue", "project": "a", "number": 45, "reqId": "r1" }""",
            Wire.gitIssue("a", 45, "r1")
        )
        assertFrame("""{ "t": "gitPull", "project": "a" }""", Wire.gitPull("a"))
        assertFrame("""{ "t": "gitFetch", "project": "a" }""", Wire.gitFetch("a"))
        assertFrame("""{ "t": "gitAutoPullUndo", "project": "a" }""", Wire.gitAutoPullUndo("a"))
        assertFrame("""{ "t": "gitDiscardAll", "project": "a" }""", Wire.gitDiscardAll("a"))
        assertFrame(
            """{ "t": "gitDiscardFiles", "project": "a", "paths": ["src/app.ts"] }""",
            Wire.gitDiscardFiles("a", listOf("src/app.ts"))
        )
        assertFrame(
            """{ "t": "gitRestoreDiscarded", "project": "a", "id": "7" }""",
            Wire.gitRestoreDiscarded("a", "7")
        )
        assertFrame("""{ "t": "gitWatch", "project": "a" }""", Wire.gitWatch("a"))
        assertFrame("""{ "t": "gitUnwatch", "project": "a" }""", Wire.gitUnwatch("a"))
    }

    @Test
    fun gitMergePr() {
        assertFrame(
            """{ "t": "gitMergePr", "project": "a", "number": 42, "method": "squash", "head": "abc",
                 "deleteBranch": true }""",
            Wire.gitMergePr("a", 42, "squash", "abc", deleteBranch = true)
        )
        assertFrame(
            """{ "t": "gitMergePr", "project": "a", "number": 42, "method": "merge", "head": "abc",
                 "deleteBranch": false, "bypass": true }""",
            Wire.gitMergePr("a", 42, "merge", "abc", deleteBranch = false, bypass = true)
        )
    }

    @Test
    fun gitMergePrWhenReady() {
        assertFrame(
            """{ "t": "gitMergePrWhenReady", "project": "a", "number": 42, "title": "Checkout",
                 "method": "rebase", "deleteBranch": true, "bypass": false }""",
            Wire.gitMergePrWhenReady(
                "a",
                GitMergeWatch(
                    42,
                    "Checkout",
                    GitMergeMethod.REBASE,
                    deleteBranch = true,
                    bypass = false
                )
            )
        )
        assertFrame(
            """{ "t": "gitMergePrCancel", "project": "a" }""",
            Wire.gitMergePrCancel("a")
        )
    }

    @Test
    fun ciFixLoop() {
        assertFrame(
            """{ "t": "ciFixLoop", "project": "a", "on": true, "agent": "Claude Code" }""",
            Wire.ciFixLoop("a", on = true, agent = "Claude Code")
        )
        assertFrame(
            """{ "t": "ciFixLoop", "project": "a", "on": false }""",
            Wire.ciFixLoop("a", on = false, agent = "")
        )
    }

    @Test
    fun gitCommitChecks() {
        assertFrame("""{ "t": "gitCommitChecks", "project": "a" }""", Wire.gitCommitChecks("a"))
    }

    @Test
    fun gitHistory() {
        assertFrame(
            """{ "t": "gitHistory", "project": "a", "skip": 100, "limit": 100 }""",
            Wire.gitHistory("a", skip = 100, limit = 100)
        )
        assertFrame(
            """{ "t": "gitHistorySearch", "project": "a", "query": "cart badge" }""",
            Wire.gitHistorySearch("a", "cart badge")
        )
        assertFrame(
            """{ "t": "gitCommitFiles", "project": "a", "hash": "abc" }""",
            Wire.gitCommitFiles("a", "abc")
        )
        assertFrame(
            """{ "t": "gitCommitPatch", "project": "a", "hash": "abc", "path": "b.ts", "oldPath": "a.ts" }""",
            Wire.gitCommitPatch("a", "abc", "b.ts", "a.ts")
        )
        assertFrame(
            """{ "t": "gitCommitPatch", "project": "a", "hash": "abc", "path": "b.ts" }""",
            Wire.gitCommitPatch("a", "abc", "b.ts", "")
        )
    }

    @Test
    fun gitBranchesAndAutoRuns() {
        assertFrame("""{ "t": "gitBranches", "project": "a" }""", Wire.gitBranches("a"))
        assertFrame(
            """{ "t": "gitCheckout", "project": "a", "branch": "feat", "remote": "origin" }""",
            Wire.gitCheckout("a", "feat", "origin")
        )
        assertFrame(
            """{ "t": "gitCreateBranch", "project": "a", "name": "feat" }""",
            Wire.gitCreateBranch("a", "feat")
        )
        assertFrame(
            """{ "t": "gitCreateBranch", "project": "a", "name": "45-ship", "issue": 45 }""",
            Wire.gitCreateBranch("a", "45-ship", issue = 45)
        )
        assertFrame("""{ "t": "gitBranchPulls", "project": "a" }""", Wire.gitBranchPulls("a"))
        assertFrame(
            """{ "t": "gitAuto", "project": "a", "kind": "commitPush", "nonce": "N-1" }""",
            Wire.gitAuto("a", "commitPush", "N-1")
        )
        assertFrame("""{ "t": "gitAutoState", "project": "a" }""", Wire.gitAutoState("a"))
        assertFrame("""{ "t": "gitAutoCancel", "project": "a" }""", Wire.gitAutoCancel("a"))
        assertFrame(
            """{ "t": "gitAutoSwitchBase", "project": "a", "base": "main" }""",
            Wire.gitAutoSwitchBase("a", "main")
        )
    }
}
