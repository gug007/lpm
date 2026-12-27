package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AILimitReply
import cx.lpm.mobile.core.model.AIRetried
import cx.lpm.mobile.core.model.CiCheck
import cx.lpm.mobile.core.model.CiFixLoop
import cx.lpm.mobile.core.model.CommitFile
import cx.lpm.mobile.core.model.CommitHookFailure
import cx.lpm.mobile.core.model.GitAutoRun
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.GitBranchPull
import cx.lpm.mobile.core.model.GitChecks
import cx.lpm.mobile.core.model.GitDiffEntry
import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.model.GitMergeRun
import cx.lpm.mobile.core.model.GitMergeWatch
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.HistoryPage
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.list
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings

private val CONFLICT_VERBS = listOf(
    "gitMergeResolve",
    "gitMergeStop",
    "gitMergeAbort",
    "gitMergeContinue",
    "gitConflictTake",
    "gitConflictResolved"
)

internal val gitParsers = parsers {
    put("git") { o ->
        Inbound.Git(
            project = o.str("project"),
            snapshot = if (o.ok) GitSnapshot.parse(o) else null,
            error = o.failure("Couldn't read the repository.")
        )
    }
    put("gitDiff") { o ->
        Inbound.GitDiff(
            project = o.str("project"),
            path = o.str("path"),
            diff = o.str("diff"),
            binary = o.bool("binary") ?: false,
            truncated = o.bool("truncated") ?: false,
            error = o.failure("Couldn't load the diff.")
        )
    }
    put("gitDiffs") { o ->
        Inbound.GitDiffs(
            project = o.str("project"),
            entries = if (o.ok) o.list("files", GitDiffEntry::parse) else emptyList(),
            error = o.failure("Couldn't load the diffs.")
        )
    }
    put("gitCommit") { o ->
        Inbound.GitCommit(
            project = o.str("project"),
            error = o.failure("Couldn't commit."),
            hook = if (o.ok) null else CommitHookFailure.parse(o.obj("hookFailure"))
        )
    }
    put("gitPush") { o -> Inbound.GitPush(o.str("project"), o.failure("Couldn't push.")) }
    put("gitGenMessage") { o ->
        Inbound.GitGenMessage(
            project = o.str("project"),
            message = if (o.ok) o.str("message") else null,
            error = o.failure("Couldn't generate a message."),
            limit = if (o.ok) null else AILimitReply.parse(o),
            retried = AIRetried.parse(o.obj("retried"))
        )
    }
    put("gitGenPr") { o ->
        Inbound.GitGenPr(
            project = o.str("project"),
            title = if (o.ok) o.str("title") else null,
            body = if (o.ok) o.str("body") else null,
            error = o.failure("Couldn't draft the pull request."),
            limit = if (o.ok) null else AILimitReply.parse(o),
            retried = AIRetried.parse(o.obj("retried"))
        )
    }
    put("gitCreatePr") { o ->
        Inbound.GitCreatePr(
            project = o.str("project"),
            url = if (o.ok) o.str("url") else null,
            error = o.failure("Couldn't create the pull request.")
        )
    }
    put("gitPull") { o -> Inbound.GitPull(o.str("project"), o.failure("Couldn't pull.")) }
    put("gitFetch") { o -> Inbound.GitFetch(o.str("project"), o.failure("Couldn't fetch.")) }
    put("gitAutoPullUndo") { o ->
        Inbound.GitAutoPullUndo(o.str("project"), o.failure("Couldn't undo the auto pull."))
    }
    put("gitBranches") { o ->
        Inbound.GitBranches(
            project = o.str("project"),
            current = o.str("current"),
            branches = if (o.ok) o.list("branches", GitBranch::parse) else emptyList(),
            error = o.failure("Couldn't list branches.")
        )
    }
    put("gitCheckout") { o ->
        Inbound.GitCheckout(o.str("project"), o.failure("Couldn't switch branch."))
    }
    put("gitCreateBranch") { o ->
        Inbound.GitCreateBranch(o.str("project"), o.failure("Couldn't create the branch."))
    }
    put("gitDiscardAll") { o ->
        Inbound.GitDiscardAll(
            project = o.str("project"),
            error = o.failure("Couldn't discard changes."),
            undo = if (o.ok) o.string("undo")?.takeIf { it.isNotEmpty() } else null
        )
    }
    put("gitRestoreDiscarded") { o ->
        Inbound.GitRestoreDiscarded(o.str("project"), o.failure("Couldn't restore the changes."))
    }
    put("gitDiscardFiles") { o ->
        Inbound.GitDiscardFiles(
            project = o.str("project"),
            paths = o.strings("paths").orEmpty(),
            undo = if (o.ok) o.string("undo")?.takeIf { it.isNotEmpty() } else null,
            error = o.failure("Couldn't discard the changes.")
        )
    }
    for (verb in CONFLICT_VERBS) {
        put(verb) { o ->
            Inbound.GitConflict(o.str("project"), verb, o.failure("The Mac couldn't do it."))
        }
    }
    put("gitMergeRun") { o -> Inbound.GitMergeStep(GitMergeRun.parse(o)) }
    put("git-changed") { o -> Inbound.GitChanged(o.str("project")) }
    put("gitBranchPulls") { o ->
        Inbound.GitBranchPulls(
            project = o.str("project"),
            pulls = if (o.ok) {
                o.objects("pulls").orEmpty().mapNotNull(GitBranchPull::parse)
            } else {
                null
            }
        )
    }
    put("gitHistorySearch") { o ->
        Inbound.GitHistorySearch(
            project = o.str("project"),
            query = o.str("query"),
            page = if (o.ok) HistoryPage.parse(o) else null,
            error = o.failure("Couldn't search the history.")
        )
    }
    put("gitHistory") { o ->
        Inbound.GitHistory(
            project = o.str("project"),
            skip = o.int("skip") ?: 0,
            page = if (o.ok) HistoryPage.parse(o) else null,
            error = o.failure("Couldn't load the history.")
        )
    }
    put("gitChecks") { o ->
        Inbound.GitChecks(
            project = o.str("project"),
            checks = if (o.ok) GitChecks.parse(o) else null,
            error = o.failure("Couldn't read CI.")
        )
    }
    put("gitCommitChecks") { o ->
        Inbound.GitCommitChecks(o.str("project"), CiCheck.commitStates(o))
    }
    put("ciFixLoop") { o ->
        Inbound.CiFixLoop(
            project = o.str("project"),
            loop = o.obj("loop")?.let(CiFixLoop::parse),
            error = o.failure("Couldn't keep fixing until green.")
        )
    }
    put("gitChecksRerun") { o ->
        Inbound.GitChecksRerun(o.str("project"), o.failure("Couldn't run the failed jobs again."))
    }
    put("gitMergePrWhenReady") { o ->
        Inbound.GitMergeWhenReady(
            project = o.str("project"),
            cancel = false,
            error = o.failure("Couldn't set up the merge.")
        )
    }
    put("gitMergePrCancel") { o ->
        Inbound.GitMergeWhenReady(
            project = o.str("project"),
            cancel = true,
            error = o.failure("Couldn't stop the merge.")
        )
    }
    put("gitMergeWatch") { o ->
        Inbound.GitMergeWatch(o.str("project"), GitMergeWatch.parse(o.obj("watch")))
    }
    put("gitMergePr") { o ->
        Inbound.GitMergePr(
            project = o.str("project"),
            number = o.int("number") ?: 0,
            deletedBranch = o.bool("deletedBranch") ?: false,
            error = o.failure("Couldn't merge the pull request.")
        )
    }
    put("gitCommitFiles") { o ->
        Inbound.GitCommitFiles(
            project = o.str("project"),
            hash = o.str("hash"),
            files = if (o.ok) o.list("files", CommitFile::parse) else null,
            error = o.failure("Couldn't load the commit.")
        )
    }
    put("gitCommitPatch") { o ->
        Inbound.GitCommitPatch(
            project = o.str("project"),
            hash = o.str("hash"),
            path = o.str("path"),
            result = if (o.ok) {
                GitDiffResult(
                    o.str("diff"),
                    binary = false,
                    truncated =
                        o.bool("truncated") ?: false
                )
            } else {
                null
            },
            error = o.failure("Couldn't load the diff.")
        )
    }
    put("gitAuto") { o ->
        Inbound.GitAuto(
            project = o.str("project"),
            run = if (o.ok) o.obj("run")?.let(GitAutoRun::parse) else null,
            error = o.failure("Couldn't start.")
        )
    }
    put("gitAutoSwitchBase") { o ->
        Inbound.GitAutoSwitchBase(
            project = o.str("project"),
            base = o.str("base"),
            error = o.failure("Couldn't switch branch."),
            pullError = o.string("pullError")
        )
    }
}
