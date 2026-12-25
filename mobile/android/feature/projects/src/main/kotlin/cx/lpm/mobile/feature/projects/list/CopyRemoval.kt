package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.MergedCopy
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.feature.projects.R

/** Whether the Mac was asked for a copy's pull request, for the commits only it has. */
sealed interface PullRequestCheck {
    /** Not needed, or a Mac that can't say enough: `merged` tells. */
    data object Unasked : PullRequestCheck

    data object Asking : PullRequestCheck

    /** The merged one that has every commit checked out in the copy; null without one. */
    data class Answered(val merged: MergedCopy?) : PullRequestCheck
}

/**
 * What the Remove confirmation knows of a copy's git status, and whether it's being read.
 * [failed]: the last look got no answer, so [snapshot] is from before it.
 */
data class CopyRemovalCheck(
    val snapshot: GitSnapshot?,
    val checking: Boolean,
    val pullRequest: PullRequestCheck = PullRequestCheck.Unasked,
    val failed: Boolean = false
) {
    internal val pending: Boolean get() = checking || pullRequest == PullRequestCheck.Asking

    /** The look is over, and nobody could tell what's in the copy now. */
    internal val isUnknown: Boolean
        get() = !checking && (failed || snapshot == null || snapshot.unreadable)

    /** What's known to go with the copy: commits still being looked up are left out. */
    fun lost(merged: Boolean): List<UnsavedWork> {
        val s = snapshot ?: return emptyList()
        return when (pullRequest) {
            PullRequestCheck.Unasked -> unsavedWork(s, merged)
            PullRequestCheck.Asking -> unsavedWork(s, merged = true)
            is PullRequestCheck.Answered -> unsavedWork(s, merged = pullRequest.merged != null)
        }
    }
}

/** Work that exists only in a copy, as the desktop's delete dialog counts it (unsavedWork.ts). */
sealed interface UnsavedWork {
    /** The files it counts. */
    val paths: List<String> get() = emptyList()

    data class Changed(override val paths: List<String>) : UnsavedWork

    data class Untracked(override val paths: List<String>) : UnsavedWork

    data class Stashes(val count: Int) : UnsavedWork

    data class NowhereElse(val count: Int) : UnsavedWork

    data class NotPushed(val count: Int) : UnsavedWork

    data class NotOnDefault(val count: Int, val branch: String) : UnsavedWork
}

/**
 * Uncommitted and untracked files, stashes, and the commits nothing else has. A Mac that
 * doesn't count those sends the ones not pushed, or without an upstream the ones not on the
 * default branch as `aheadOfDefault`. A copy that has [merged] only loses the commits
 * on its other branches.
 */
fun unsavedWork(s: GitSnapshot, merged: Boolean = false): List<UnsavedWork> {
    if (!s.isRepo) return emptyList()
    val untracked = s.files.filter { it.status == "untracked" }.map { it.path }
    val changed = s.files.filter { it.status != "untracked" }.map { it.path }.distinct()
    return buildList {
        if (changed.isNotEmpty()) add(UnsavedWork.Changed(changed))
        if (untracked.isNotEmpty()) add(UnsavedWork.Untracked(untracked))
        s.onlyHere?.let {
            if (it.stashes > 0) add(UnsavedWork.Stashes(it.stashes))
            val commits = if (merged) it.offHead else it.commits
            if (commits > 0) add(UnsavedWork.NowhereElse(commits))
            return@buildList
        }
        if (merged) return@buildList
        val ahead = s.aheadOfDefault
        if (s.hasUpstream) {
            if (s.ahead > 0) add(UnsavedWork.NotPushed(s.ahead))
        } else if (ahead != null && ahead > 0 && s.defaultBranch.isNotEmpty()) {
            add(UnsavedWork.NotOnDefault(ahead, s.defaultBranch))
        }
    }
}

/**
 * The branch lpm made for a worktree, deleted with it, unless the project names
 * another. Mirrors projects_crud.rs worktree_branch_name.
 */
fun worktreeBranchName(name: String): String {
    val component = StringBuilder()
    for (ch in name) {
        val keep = ch.code < ASCII_LIMIT && (ch.isLetterOrDigit() || ch == '-' || ch == '_')
        val normalized = if (keep) ch else '-'
        if (normalized != '-' || !component.endsWith('-')) component.append(normalized)
    }
    val trimmed = component.trim('-')
    return "lpm/${trimmed.ifEmpty { "worktree" }}"
}

/** The branch a worktree's removal deletes. */
internal val Project.lpmBranch: String get() = worktreeBranch ?: worktreeBranchName(name)

/** Cuts a path's folders and keeps the file's name, as the desktop's `middleTruncatePath`. */
internal fun cutPath(path: String, max: Int): String {
    if (path.length <= max) return path
    val name = path.substringAfterLast('/')
    val room = max - name.length - 2
    if (room >= 1) return "${path.take(room)}…/$name"
    if (name.length <= max) return name
    val keep = max - 1
    val head = keep * HEAD_PERCENT / 100
    return "${name.take(head)}…${name.takeLast(keep - head)}"
}

/**
 * The confirmation's message: what removing deletes, the [cleanup] script that runs
 * before it goes, then the work only the copy has, or that its pull request has it.
 */
@Composable
fun copyRemovalMessage(
    project: Project,
    check: CopyRemovalCheck?,
    cleanup: String? = null,
    merged: Boolean = false
): String {
    val removes = if (project.worktree) {
        stringResource(
            R.string.project_remove_worktree_message,
            project.label,
            project.lpmBranch
        )
    } else {
        stringResource(R.string.project_remove_message, project.label)
    }
    val deletes = if (cleanup.isNullOrEmpty()) {
        removes
    } else {
        removes + "\n\n" + stringResource(R.string.project_remove_cleanup, cleanup)
    }
    if (check == null || check.checking) {
        return deletes + "\n\n" + stringResource(R.string.project_remove_checking)
    }
    val work = check.lost(merged)
    val lines = work.flatMap {
        val bullet = stringResource(R.string.project_remove_bullet, unsavedWorkText(it))
        listOf(bullet) + shown(it.paths)
    }
    if (check.isUnknown) {
        val unchecked = if (lines.isEmpty()) {
            stringResource(R.string.project_remove_unchecked)
        } else {
            stringResource(R.string.project_remove_unchecked_last_seen, lines.joinToString("\n"))
        }
        return deletes + "\n\n" + unchecked
    }
    return listOfNotNull(
        deletes,
        lines.takeIf { it.isNotEmpty() }
            ?.joinToString("\n", prefix = stringResource(R.string.project_remove_unsaved) + "\n"),
        pullRequestNote(check, nothingLost = work.isEmpty())
    ).joinToString("\n\n")
}

/** The first files behind a count, so junk can be told from real work. */
@Composable
private fun shown(paths: List<String>): List<String> {
    val more = paths.size - PATHS_SHOWN
    return paths.take(PATHS_SHOWN).map { cutPath(it, PATH_ROOM) } +
        listOfNotNull(
            if (more > 0) {
                pluralStringResource(R.plurals.project_remove_more_files, more, more)
            } else {
                null
            }
        )
}

/** The calm line in place of a warning about commits a merged pull request has. */
@Composable
private fun pullRequestNote(check: CopyRemovalCheck, nothingLost: Boolean): String? {
    val commits = check.snapshot?.onlyHere?.headCommits ?: 0
    if (commits <= 0) return null
    return when (val pr = check.pullRequest) {
        PullRequestCheck.Unasked -> null

        PullRequestCheck.Asking ->
            pluralStringResource(R.plurals.project_remove_checking_merged, commits, commits)

        is PullRequestCheck.Answered -> pr.merged?.let {
            val text = pluralStringResource(
                if (it.isGitLab) {
                    R.plurals.project_remove_merge_request
                } else {
                    R.plurals.project_remove_pull_request
                },
                commits,
                it.number,
                commits
            )
            if (nothingLost) {
                text + " " + stringResource(R.string.project_remove_nothing_lost)
            } else {
                text
            }
        }
    }
}

@Composable
internal fun unsavedWorkText(work: UnsavedWork): String = when (work) {
    is UnsavedWork.Changed ->
        pluralStringResource(R.plurals.project_remove_changed, work.paths.size, work.paths.size)

    is UnsavedWork.Untracked ->
        pluralStringResource(R.plurals.project_remove_untracked, work.paths.size, work.paths.size)

    is UnsavedWork.Stashes ->
        pluralStringResource(R.plurals.project_remove_stashes, work.count, work.count)

    is UnsavedWork.NowhereElse ->
        pluralStringResource(R.plurals.project_remove_nowhere_else, work.count, work.count)

    is UnsavedWork.NotPushed ->
        pluralStringResource(R.plurals.project_remove_not_pushed, work.count, work.count)

    is UnsavedWork.NotOnDefault -> pluralStringResource(
        R.plurals.project_remove_not_on_default,
        work.count,
        work.count,
        work.branch
    )
}

private const val ASCII_LIMIT = 128
private const val PATHS_SHOWN = 5
private const val PATH_ROOM = 33
private const val HEAD_PERCENT = 45
