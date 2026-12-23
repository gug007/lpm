package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.model.CommitPick
import cx.lpm.mobile.core.model.IssueStartRequest
import cx.lpm.mobile.core.model.LastTurn
import cx.lpm.mobile.core.protocol.Wire

// The review's extras: the look for secrets, the branch's changes, the review on
// its pull request and the comments still open on it, its issues, why a check failed,
// and saving an edit from the file preview.

fun LpmClient.scanSecrets(
    project: String,
    files: List<String>,
    picks: List<CommitPick> = emptyList()
) = send(Wire.gitScanSecrets(project, files, picks))

fun LpmClient.requestFileParts(project: String, path: String, reqId: String) =
    send(Wire.gitFileParts(project, path, reqId))

fun LpmClient.requestBranchFiles(project: String) = send(Wire.gitBranchFiles(project))

fun LpmClient.requestTurnFiles(project: String) = send(Wire.gitTurnFiles(project))

fun LpmClient.requestTurnDiffs(project: String, turn: LastTurn, paths: List<String>) =
    send(Wire.gitTurnDiffs(project, turn.base, turn.head, paths))

fun LpmClient.requestBranchDiffs(project: String, paths: List<String>) =
    send(Wire.gitBranchDiffs(project, paths))

fun LpmClient.requestPrDiscussion(project: String) = send(Wire.gitPrDiscussion(project))

fun LpmClient.requestReviewThreads(project: String, number: Int) =
    send(Wire.gitReviewThreads(project, number))

fun LpmClient.replyToReviewThread(project: String, number: Int, thread: String, body: String) =
    send(Wire.gitReviewReply(project, number, thread, body))

fun LpmClient.resolveReviewThread(project: String, number: Int, thread: String) =
    send(Wire.gitReviewResolve(project, number, thread))

fun LpmClient.requestIssues(project: String, fresh: Boolean = false, reqId: String? = null) =
    send(Wire.gitIssues(project, fresh, reqId))

fun LpmClient.startFromIssue(request: IssueStartRequest, reqId: String) =
    send(Wire.startFromIssue(request, reqId))

fun LpmClient.requestIssue(project: String, number: Int, reqId: String) =
    send(Wire.gitIssue(project, number, reqId))

fun LpmClient.requestCheckLog(project: String, url: String) = send(Wire.gitCheckLog(project, url))

fun LpmClient.writeFile(
    project: String,
    path: String,
    content: String,
    base: String,
    reqId: String
) = send(Wire.writeFile(project, path, content, base, reqId))
