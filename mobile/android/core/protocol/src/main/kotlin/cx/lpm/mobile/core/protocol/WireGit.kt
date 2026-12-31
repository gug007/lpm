package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AIRetry
import cx.lpm.mobile.core.model.CommitPick
import cx.lpm.mobile.core.model.GitMergeWatch
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

/** Git review & ship, and the Auto Commit / Auto Create PR runs. */
sealed interface WireGit {
    fun git(project: String): String = frame("git") { put("project", project) }

    fun gitDiff(project: String, path: String): String = frame("gitDiff") {
        put("project", project)
        put("path", path)
    }

    fun gitDiffs(project: String, paths: List<String>): String = frame("gitDiffs") {
        put("project", project)
        putStrings("paths", paths)
    }

    /**
     * [picks] are files with only some of their changes in it. [skipHooks] commits with
     * `--no-verify`: the hook panel's Commit Without Hooks.
     */
    fun gitCommit(
        project: String,
        message: String,
        files: List<String>,
        picks: List<CommitPick> = emptyList(),
        skipHooks: Boolean = false
    ): String = frame("gitCommit") {
        put("project", project)
        put("message", message)
        putStrings("files", files)
        putPicks(picks)
        if (skipHooks) put("skipHooks", true)
    }

    fun gitPush(project: String): String = frame("gitPush") { put("project", project) }

    fun gitGenMessage(
        project: String,
        files: List<String>,
        picks: List<CommitPick> = emptyList(),
        retry: AIRetry? = null
    ): String = frame("gitGenMessage") {
        put("project", project)
        putStrings("files", files)
        putPicks(picks)
        putRetry(retry)
    }

    fun gitGenPr(project: String, retry: AIRetry? = null): String = frame("gitGenPr") {
        put("project", project)
        putRetry(retry)
    }

    fun gitCreatePr(
        project: String,
        title: String,
        body: String,
        draft: Boolean,
        closeIssue: Boolean?
    ): String = frame("gitCreatePr") {
        put("project", project)
        put("title", title)
        put("body", body)
        if (draft) put("draft", true)
        closeIssue?.let { put("closeIssue", it) }
    }

    fun gitPull(project: String): String = frame("gitPull") { put("project", project) }

    fun gitFetch(project: String): String = frame("gitFetch") { put("project", project) }

    fun gitAutoPullUndo(project: String): String = frame("gitAutoPullUndo") {
        put("project", project)
    }

    fun gitBranches(project: String): String = frame("gitBranches") { put("project", project) }

    fun gitHistory(project: String, skip: Int, limit: Int): String = frame("gitHistory") {
        put("project", project)
        put("skip", skip)
        put("limit", limit)
    }

    // A Mac whose `features` has "gitHistorySearch".
    fun gitHistorySearch(project: String, query: String): String = frame("gitHistorySearch") {
        put("project", project)
        put("query", query)
    }

    // CI (a Mac whose `features` has "gitChecks").
    fun gitChecks(project: String): String = frame("gitChecks") { put("project", project) }

    // A Mac whose `features` has "gitCommitChecks".
    fun gitCommitChecks(project: String): String =
        frame("gitCommitChecks") { put("project", project) }

    // A Mac whose `features` has "gitMerge"; [bypass] only for one with "gitMergeWhenReady".
    fun gitMergePr(
        project: String,
        number: Int,
        method: String,
        head: String,
        deleteBranch: Boolean,
        bypass: Boolean = false
    ): String = frame("gitMergePr") {
        put("project", project)
        put("number", number)
        put("method", method)
        put("head", head)
        put("deleteBranch", deleteBranch)
        if (bypass) put("bypass", true)
    }

    // Only for a Mac whose `features` has "gitMergeWhenReady".
    fun gitMergePrWhenReady(project: String, watch: GitMergeWatch): String =
        frame("gitMergePrWhenReady") {
            put("project", project)
            put("number", watch.number)
            put("title", watch.title)
            put("method", watch.method.wire)
            put("deleteBranch", watch.deleteBranch)
            put("bypass", watch.bypass)
        }

    fun gitMergePrCancel(project: String): String =
        frame("gitMergePrCancel") { put("project", project) }

    fun gitChecksRerun(project: String, runIds: List<String>): String = frame("gitChecksRerun") {
        put("project", project)
        putJsonArray("runIds") { runIds.forEach { add(it) } }
    }

    // Keep fixing until green on (naming the fixing agent) or off; a Mac whose
    // `features` has "ciFixLoop".
    fun ciFixLoop(project: String, on: Boolean, agent: String): String = frame("ciFixLoop") {
        put("project", project)
        put("on", on)
        if (on) put("agent", agent)
    }

    fun gitCommitFiles(project: String, hash: String): String = frame("gitCommitFiles") {
        put("project", project)
        put("hash", hash)
    }

    /** One file's patch in a commit; a renamed file passes where it came from. */
    fun gitCommitPatch(project: String, hash: String, path: String, oldPath: String?): String =
        frame("gitCommitPatch") {
            put("project", project)
            put("hash", hash)
            put("path", path)
            putNonEmpty("oldPath", oldPath)
        }

    fun gitCheckout(project: String, branch: String, remote: String): String =
        frame("gitCheckout") {
            put("project", project)
            put("branch", branch)
            put("remote", remote)
        }

    // [issue] only for a Mac whose `features` has "gitBranchIssue".
    fun gitCreateBranch(project: String, name: String, issue: Int? = null): String =
        frame("gitCreateBranch") {
            put("project", project)
            put("name", name)
            issue?.let { put("issue", it) }
        }

    // A Mac whose `features` has "gitBranchPulls".
    fun gitBranchPulls(project: String): String =
        frame("gitBranchPulls") { put("project", project) }

    fun gitDiscardAll(project: String): String = frame("gitDiscardAll") { put("project", project) }

    /**
     * Discard the changes to [paths] only. Only for a Mac whose `features` has
     * "gitDiscardFiles".
     */
    fun gitDiscardFiles(project: String, paths: List<String>): String = frame("gitDiscardFiles") {
        put("project", project)
        putStrings("paths", paths)
    }

    /** Only for a Mac whose `features` has "gitConflicts", as the five below. */
    fun gitMergeResolve(project: String): String =
        frame("gitMergeResolve") { put("project", project) }

    fun gitMergeStop(project: String): String = frame("gitMergeStop") { put("project", project) }

    fun gitMergeAbort(project: String): String = frame("gitMergeAbort") { put("project", project) }

    fun gitMergeContinue(project: String): String =
        frame("gitMergeContinue") { put("project", project) }

    fun gitConflictTake(project: String, path: String, side: String): String =
        frame("gitConflictTake") {
            put("project", project)
            put("path", path)
            put("side", side)
        }

    fun gitConflictResolved(project: String, path: String): String = frame("gitConflictResolved") {
        put("project", project)
        put("path", path)
    }

    fun gitRestoreDiscarded(project: String, id: String): String = frame("gitRestoreDiscarded") {
        put("project", project)
        put("id", id)
    }

    fun gitAuto(project: String, kind: String, nonce: String): String = frame("gitAuto") {
        put("project", project)
        put("kind", kind)
        put("nonce", nonce)
    }

    fun gitAutoState(project: String): String = frame("gitAutoState") { put("project", project) }

    fun gitAutoCancel(project: String): String = frame("gitAutoCancel") { put("project", project) }

    fun gitAutoSwitchBase(project: String, base: String): String = frame("gitAutoSwitchBase") {
        put("project", project)
        put("base", base)
    }

    fun gitWatch(project: String): String = frame("gitWatch") { put("project", project) }

    fun gitUnwatch(project: String): String = frame("gitUnwatch") { put("project", project) }
}

/** `parts` goes only with picks, which only a Mac that takes them gets to have. */
internal fun JsonObjectBuilder.putPicks(picks: List<CommitPick>) {
    if (picks.isEmpty()) return
    putJsonArray("parts") {
        picks.forEach { pick ->
            addJsonObject {
                put("path", pick.path)
                put("stamp", pick.stamp)
                putJsonArray("parts") { pick.ticked.sorted().forEach { add(it) } }
            }
        }
    }
}

/** A run sent again after a limit: the account, agent or Claude model it runs on instead. */
private fun JsonObjectBuilder.putRetry(retry: AIRetry?) {
    retry?.account?.let { put("account", it) }
    retry?.agent?.let { put("agent", it) }
    retry?.model?.let { put("model", it) }
}
