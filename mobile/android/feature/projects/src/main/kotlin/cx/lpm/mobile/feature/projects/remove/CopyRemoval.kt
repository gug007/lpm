package cx.lpm.mobile.feature.projects.remove

import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.MergedCopy
import cx.lpm.mobile.core.model.OnlyHere
import cx.lpm.mobile.core.model.Project

/** Whether the Mac was asked for a copy's pull request, for the commits only it has. */
sealed interface PullRequestCheck {
    /** Not needed, or a Mac that can't say enough: `merged` tells. */
    data object Unasked : PullRequestCheck

    data object Asking : PullRequestCheck

    /** The merged one that has every commit checked out in the copy; null without one. */
    data class Answered(val merged: MergedCopy?) : PullRequestCheck
}

/**
 * A copy about to be removed, with what's known of its git status, and whether that is
 * being read. [failed]: the last look got no answer, so [snapshot] is from before it.
 */
data class CopyRemoval(
    val project: Project,
    val snapshot: GitSnapshot?,
    val checking: Boolean = false,
    /** The script that runs before it goes. */
    val cleanup: String = "",
    /** What the project it was made from is called. */
    val original: String = "",
    val pullRequest: PullRequestCheck = PullRequestCheck.Unasked,
    /** Its pull request has merged, by a Mac that can't say with which commits. */
    val merged: Boolean = false,
    /** The worktree's branch, and the commits on it, stay. */
    val keepsBranch: Boolean = false,
    val failed: Boolean = false
) {
    val isBeingChecked: Boolean get() = checking || pullRequest == PullRequestCheck.Asking

    /** The look is over, and nobody could tell what's in the copy now. */
    val isUnknown: Boolean
        get() = !checking && (failed || snapshot == null || snapshot.unreadable)

    /** The branch that can stay, on a Mac that can leave it. */
    val branch: OnlyHere? get() = snapshot?.onlyHere?.takeIf { it.branch != null }

    /**
     * Whether a worktree's branch stays unless it's chosen otherwise: it has commits
     * found nowhere else, and no pull request has merged them.
     */
    val keepsBranchByItself: Boolean
        get() = (snapshot?.onlyHere?.branchCommits ?: 0) > 0 &&
            (pullRequest as? PullRequestCheck.Answered)?.merged == null

    /** What's known to go with the copy: commits still being looked up are left out. */
    val lost: List<UnsavedWork>
        get() {
            val s = snapshot ?: return emptyList()
            val isMerged = when (pullRequest) {
                PullRequestCheck.Unasked -> merged
                PullRequestCheck.Asking -> true
                is PullRequestCheck.Answered -> pullRequest.merged != null
            }
            return unsavedWork(s, isMerged, keepsBranch, original)
        }
}

/** Work that exists only in a copy, as the desktop's delete dialog counts it (unsavedWork.ts). */
sealed interface UnsavedWork {
    /** The files it counts. */
    val paths: List<String> get() = emptyList()

    /** Review Changes has them. */
    val reviewable: Boolean get() = false

    data class Changed(override val paths: List<String>) : UnsavedWork {
        override val reviewable get() = true
    }

    data class Untracked(override val paths: List<String>) : UnsavedWork {
        override val reviewable get() = true
    }

    /** Files Git ignores that aren't as they are in [original]. */
    data class Ignored(override val paths: List<String>, val original: String) : UnsavedWork

    data class Stashes(val count: Int) : UnsavedWork

    data class NowhereElse(val count: Int) : UnsavedWork

    data class NotPushed(val count: Int) : UnsavedWork

    data class NotOnDefault(val count: Int, val branch: String) : UnsavedWork
}

/**
 * Uncommitted and untracked files, stashes, and the commits nothing else has. A Mac that
 * doesn't count those sends the ones not pushed, or without an upstream the ones not on the
 * default branch as `aheadOfDefault`. A copy that has [merged] only loses the commits
 * on its other branches, and one that [keepsBranch] those on none.
 */
fun unsavedWork(
    s: GitSnapshot,
    merged: Boolean = false,
    keepsBranch: Boolean = false,
    original: String = ""
): List<UnsavedWork> {
    if (!s.isRepo) return emptyList()
    val untracked = s.files.filter { it.status == "untracked" }.map { it.path }
    val changed = s.files.filter { it.status != "untracked" }.map { it.path }.distinct()
    return buildList {
        if (changed.isNotEmpty()) add(UnsavedWork.Changed(changed))
        if (untracked.isNotEmpty()) add(UnsavedWork.Untracked(untracked))
        s.onlyHere?.let {
            if (it.ignored.isNotEmpty()) add(UnsavedWork.Ignored(it.ignored, original))
            if (it.stashes > 0) add(UnsavedWork.Stashes(it.stashes))
            val commits = when {
                keepsBranch -> it.offBranch
                merged -> it.offHead
                else -> it.commits
            }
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
 * Copies with work to lose first, then those that couldn't be checked, and how many both
 * are, once every one has been looked at by a Mac that counts all of it.
 */
internal fun List<CopyRemoval>.byRisk(): Pair<List<CopyRemoval>, Int> {
    val known = all { copy ->
        val s = copy.snapshot
        !copy.isBeingChecked &&
            (copy.isUnknown || s?.isRepo == false || s?.onlyHere?.head != null)
    }
    if (!known) return this to 0
    val (risky, rest) = partition { it.lost.isNotEmpty() }
    val (unknown, safe) = rest.partition { it.isUnknown }
    return risky + unknown + safe to risky.size + unknown.size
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

private const val ASCII_LIMIT = 128
private const val HEAD_PERCENT = 45
