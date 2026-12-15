package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.IssueStartRequest
import kotlinx.serialization.json.put

/**
 * The review's extras: secrets, branch scope, the PR review and its open comments, issues,
 * check logs, saving a file.
 */
sealed interface WireGitExtras {
    fun gitScanSecrets(project: String, files: List<String>): String = frame("gitScanSecrets") {
        put("project", project)
        putStrings("files", files)
    }

    fun gitBranchFiles(project: String): String = frame("gitBranchFiles") {
        put("project", project)
    }

    fun gitBranchDiffs(project: String, paths: List<String>): String = frame("gitBranchDiffs") {
        put("project", project)
        putStrings("paths", paths)
    }

    fun gitPrDiscussion(project: String): String = frame("gitPrDiscussion") {
        put("project", project)
    }

    fun gitReviewThreads(project: String, number: Int): String = frame("gitReviewThreads") {
        put("project", project)
        put("number", number)
    }

    fun gitReviewReply(project: String, number: Int, thread: String, body: String): String =
        frame("gitReviewReply") {
            put("project", project)
            put("number", number)
            put("thread", thread)
            put("body", body)
        }

    fun gitReviewResolve(project: String, number: Int, thread: String): String =
        frame("gitReviewResolve") {
            put("project", project)
            put("number", number)
            put("thread", thread)
        }

    fun gitIssues(project: String, fresh: Boolean = false, reqId: String? = null): String =
        frame("gitIssues") {
            put("project", project)
            if (fresh) put("fresh", true)
            if (reqId != null) put("reqId", reqId)
        }

    fun startFromIssue(r: IssueStartRequest, reqId: String): String = frame("startFromIssue") {
        put("project", r.project)
        put("number", r.issue.number)
        put("title", r.issue.title)
        put("agent", r.launch.agent)
        put("model", r.launch.model)
        put("effort", r.launch.effort)
        put("prompt", r.launch.prompt)
        put("where", r.place.wire)
        put("closeIssue", r.closesIssue)
        put("reqId", reqId)
    }

    fun gitIssue(project: String, number: Int, reqId: String): String = frame("gitIssue") {
        put("project", project)
        put("number", number)
        put("reqId", reqId)
    }

    fun gitCheckLog(project: String, url: String): String = frame("gitCheckLog") {
        put("project", project)
        put("url", url)
    }

    fun writeFile(
        project: String,
        path: String,
        content: String,
        base: String,
        reqId: String
    ): String = frame("writeFile") {
        put("project", project)
        put("path", path)
        put("content", content)
        put("base", base)
        put("reqId", reqId)
    }
}
