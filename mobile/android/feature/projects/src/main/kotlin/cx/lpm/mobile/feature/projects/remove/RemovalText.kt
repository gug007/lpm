package cx.lpm.mobile.feature.projects.remove

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.OnlyHere
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.feature.projects.R

/** What goes, for one copy. */
@Composable
internal fun deletesText(project: Project, keepsBranch: Boolean = false): String = when {
    !project.worktree -> stringResource(R.string.project_remove_message, project.label)

    keepsBranch -> stringResource(R.string.project_remove_worktree_only_message, project.label)

    else -> stringResource(
        R.string.project_remove_worktree_message,
        project.label,
        project.lpmBranch
    )
}

/** The [scripts] that run before the copies go, one of each copy's. */
@Composable
internal fun cleanupNote(scripts: List<String>): String? {
    val each = scripts.filter { it.isNotEmpty() }.distinct().ifEmpty { return null }
    return stringResource(
        if (scripts.size == 1) {
            R.string.project_remove_cleanup
        } else {
            R.string.project_remove_cleanup_several
        },
        each.joinToString(", ")
    )
}

/** "1 of 2 has unsaved work"; null while nothing is known to be at risk. */
@Composable
internal fun riskNote(copies: List<CopyRemoval>): String? {
    val atRisk = copies.byRisk().second
    return when {
        atRisk == 0 -> null

        copies.any { it.isUnknown } ->
            stringResource(R.string.project_remove_may_be_at_risk, atRisk, copies.size)

        else ->
            pluralStringResource(R.plurals.project_remove_at_risk, atRisk, atRisk, copies.size)
    }
}

/** What a copy has that would be lost, on its row among several. */
@Composable
internal fun rowNote(copy: CopyRemoval): String? {
    val left = copy.lost.map { unsavedWorkText(it) }.joinToString(", ")
    return when {
        !copy.isUnknown -> left.ifEmpty { null }
        left.isEmpty() -> stringResource(R.string.project_remove_row_unchecked)
        else -> stringResource(R.string.project_remove_row_last_seen, left)
    }
}

/** The calm line in place of a warning about commits a merged pull request has. */
@Composable
internal fun pullRequestNote(copy: CopyRemoval): String? {
    val commits = copy.snapshot?.onlyHere?.headCommits ?: 0
    if (copy.keepsBranch || commits <= 0) return null
    return when (val pr = copy.pullRequest) {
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
            if (copy.lost.isEmpty()) {
                text + " " + stringResource(R.string.project_remove_nothing_lost)
            } else {
                text
            }
        }
    }
}

/** Under Keep its branch: what stays, and where. [keeper] has the branch. */
@Composable
internal fun branchNote(only: OnlyHere, keeper: String, keeps: Boolean): String {
    val commits = only.branchCommits
    val where = only.branchIn ?: keeper
    return when {
        commits > 0 -> pluralStringResource(
            if (keeps) {
                R.plurals.project_remove_branch_commits_stay
            } else {
                R.plurals.project_remove_branch_commits_would_stay
            },
            commits,
            commits,
            where
        )

        keeps -> stringResource(R.string.project_remove_branch_stays, where)

        else -> stringResource(R.string.project_remove_branch_would_stay, where)
    }
}

/** The first files behind a count, so junk can be told from real work. */
@Composable
internal fun shownPaths(paths: List<String>): List<String> {
    val more = paths.size - PATHS_SHOWN
    val shown = paths.take(PATHS_SHOWN).map { cutPath(it, PATH_ROOM) }
    if (more <= 0) return shown
    return shown + pluralStringResource(R.plurals.project_remove_more_files, more, more)
}

@Composable
internal fun unsavedWorkText(work: UnsavedWork): String = when (work) {
    is UnsavedWork.Changed ->
        pluralStringResource(R.plurals.project_remove_changed, work.paths.size, work.paths.size)

    is UnsavedWork.Untracked ->
        pluralStringResource(R.plurals.project_remove_untracked, work.paths.size, work.paths.size)

    is UnsavedWork.Ignored -> {
        val count = work.paths.size
        if (work.original.isEmpty()) {
            pluralStringResource(R.plurals.project_remove_ignored, count, count)
        } else {
            pluralStringResource(R.plurals.project_remove_ignored_from, count, count, work.original)
        }
    }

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

private const val PATHS_SHOWN = 5
private const val PATH_ROOM = 33
