package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.BranchScope
import cx.lpm.mobile.core.model.CheckLog
import cx.lpm.mobile.core.model.CommitFileChanges
import cx.lpm.mobile.core.model.FileWriteResult
import cx.lpm.mobile.core.model.GitDiffEntry
import cx.lpm.mobile.core.model.LastTurn
import cx.lpm.mobile.core.model.PrDiscussion
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.core.model.RepoIssueText
import cx.lpm.mobile.core.model.ReviewThread
import cx.lpm.mobile.core.model.ReviewThreads
import cx.lpm.mobile.core.model.SecretFinding
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.list
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings
import kotlinx.serialization.json.JsonObject

/** What the look for secrets found; empty on a failure, which never stops a commit. */
data class SecretScanReply(
    val project: String,
    val findings: List<SecretFinding>,
    val error: String?
) : Inbound

/**
 * A changed file as the changes it goes in by; no [file] for one that only goes in whole.
 */
data class FilePartsReply(val reqId: String, val file: CommitFileChanges?, val error: String?) :
    Inbound

/** The branch's changes; [scope] null when there's nothing to compare with. */
data class BranchFilesReply(val project: String, val scope: BranchScope?, val error: String?) :
    Inbound

data class BranchDiffsReply(
    val project: String,
    val entries: List<GitDiffEntry>,
    val error: String?
) : Inbound

/** What the last turn an agent took changed; [turn] null when there's none to show. */
data class TurnFilesReply(val project: String, val turn: LastTurn?, val error: String?) : Inbound

/** Diffs between the two copies a [TurnFilesReply] named. */
data class TurnDiffsReply(
    val project: String,
    val base: String,
    val head: String,
    val entries: List<GitDiffEntry>
) : Inbound

data class PrDiscussionReply(
    val project: String,
    val discussion: PrDiscussion?,
    val error: String?
) : Inbound

/** The review comments still open on the pull request; [open] null when the Mac can't say. */
data class ReviewThreadsReply(val project: String, val open: ReviewThreads?) : Inbound

/** How a reply to an open review comment, or resolving it, went. */
data class ReviewThreadChange(
    val project: String,
    val number: Int,
    val thread: String,
    val resolved: Boolean,
    val error: String?
) : Inbound

/**
 * The repository's open issues; null when the Mac couldn't read them, with why. [reqId]
 * echoes the Issues list's own request.
 */
data class RepoIssuesReply(
    val project: String,
    val issues: List<RepoIssue>?,
    val reqId: String = "",
    val error: String? = null
) : Inbound

/** One issue read: as the @ menu puts it in the message, and as an agent is told it. */
data class RepoIssueReply(val reqId: String, val issue: RepoIssueText?, val error: String?) :
    Inbound

/** The project an agent started on an issue works in, or why it didn't start. */
data class IssueStartReply(val reqId: String, val project: String?, val error: String?) :
    Inbound

data class CheckLogReply(
    val project: String,
    val url: String,
    val log: CheckLog?,
    val error: String?
) : Inbound

data class FileWriteReply(val result: FileWriteResult) : Inbound

internal val gitExtrasParsers = parsers {
    put("gitScanSecrets") { o ->
        SecretScanReply(
            project = o.str("project"),
            findings = if (o.ok) {
                o.objects(
                    "findings"
                ).orEmpty().mapNotNull(SecretFinding::parse)
            } else {
                emptyList()
            },
            error = o.failure("Couldn't check the commit for secrets.")
        )
    }
    put("gitFileParts") { o ->
        FilePartsReply(
            reqId = o.str("reqId"),
            file = if (o.ok) CommitFileChanges.parse(o.obj("file")) else null,
            error = o.failure("Couldn't read the file's changes.")
        )
    }
    put("gitBranchFiles") { o ->
        BranchFilesReply(
            project = o.str("project"),
            scope = if (o.ok) BranchScope.parse(o) else null,
            error = o.failure("Couldn't read the branch.")
        )
    }
    put("gitBranchDiffs") { o ->
        BranchDiffsReply(
            project = o.str("project"),
            entries = o.list("files", GitDiffEntry::parse),
            error = o.failure("Couldn't load the diffs.")
        )
    }
    put("gitTurnFiles") { o ->
        TurnFilesReply(
            project = o.str("project"),
            turn = if (o.ok) o.obj("turn")?.let(LastTurn::parse) else null,
            error = o.failure("Couldn't read the last turn.")
        )
    }
    put("gitTurnDiffs") { o ->
        TurnDiffsReply(
            project = o.str("project"),
            base = o.str("base"),
            head = o.str("head"),
            entries = o.list("files", GitDiffEntry::parse)
        )
    }
    put("gitPrDiscussion") { o ->
        PrDiscussionReply(
            project = o.str("project"),
            discussion = if (o.ok) {
                o.obj("discussion")?.let {
                    PrDiscussion.parse(it, o.str("prompt"))
                }
            } else {
                null
            },
            error = o.failure("Couldn't read the pull request.")
        )
    }
    put("gitReviewThreads") { o ->
        ReviewThreadsReply(
            project = o.str("project"),
            open = if (o.ok) {
                ReviewThreads(
                    number = o.int("number") ?: 0,
                    threads = o.objects("threads").orEmpty().mapNotNull(ReviewThread::parse),
                    prompt = o.str("prompt")
                )
            } else {
                null
            }
        )
    }
    put("gitReviewReply") { o -> threadChange(o, resolved = false) }
    put("gitReviewResolve") { o -> threadChange(o, resolved = true) }
    put("gitIssues") { o ->
        RepoIssuesReply(
            project = o.str("project"),
            issues = if (o.ok) {
                o.objects("issues").orEmpty().mapNotNull(RepoIssue::parse)
            } else {
                null
            },
            reqId = o.str("reqId"),
            error = o.failure("Couldn't read the issues.")
        )
    }
    put("gitIssue") { o ->
        val issue = if (o.ok) o.obj("issue") else null
        RepoIssueReply(
            reqId = o.str("reqId"),
            issue = issue?.string("mention")?.let {
                RepoIssueText(mention = it, prompt = issue.string("prompt").orEmpty())
            },
            error = o.failure("Couldn't read the issue.")
        )
    }
    put("startFromIssue") { o ->
        IssueStartReply(
            reqId = o.str("reqId"),
            project = if (o.ok) o.string("project") else null,
            error = o.failure("Couldn't start the agent.")
        )
    }
    put("gitCheckLog") { o ->
        CheckLogReply(
            project = o.str("project"),
            url = o.str("url"),
            log = if (o.ok) {
                CheckLog(
                    o.str("step"),
                    o.strings("lines").orEmpty(),
                    o.bool("more") ?: false
                )
            } else {
                null
            },
            error = o.failure("Couldn't read the log.")
        )
    }
    put("writeFile") { o ->
        FileWriteReply(
            FileWriteResult(
                reqId = o.string("reqId").orEmpty(),
                sha256 = if (o.ok) o.string("sha256") else null,
                changed = o.bool("changed") ?: false,
                error = o.failure("Couldn't save the file.")
            )
        )
    }
}

private fun threadChange(o: JsonObject, resolved: Boolean) = ReviewThreadChange(
    project = o.str("project"),
    number = o.int("number") ?: 0,
    thread = o.str("thread"),
    resolved = resolved,
    error = o.failure(
        if (resolved) "Couldn't resolve it on GitHub." else "Couldn't reply on GitHub."
    )
)
