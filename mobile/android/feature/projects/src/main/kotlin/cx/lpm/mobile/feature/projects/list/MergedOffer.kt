package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.projects.MergedCopiesState
import cx.lpm.mobile.core.model.CopyScripts
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.offeredToRemove
import cx.lpm.mobile.feature.projects.R

/** Merged copies to remove together, and their original's name when they share one. */
data class MergedOffer(val copies: List<Project>, val original: String?) {
    companion object {
        /** Null with none to offer. */
        fun of(projects: List<Project>, merged: MergedCopiesState): MergedOffer? {
            val copies = projects.offeredToRemove(merged.copies, merged.dismissed)
                .ifEmpty { return null }
            val original = copies.map { it.parentName }.distinct().singleOrNull()
            return MergedOffer(copies, projects.firstOrNull { it.name == original }?.label)
        }
    }
}

/** The script that removing [copy] runs first, unless it's held. */
internal fun Map<String, CopyScripts>.cleanup(copy: Project): String? =
    get(copy.name)?.cleanup?.takeUnless { it.held }?.command

/**
 * Copies with work to lose first, then those that couldn't be checked, and how many both
 * are, once every one has been looked at by a Mac that counts all of it.
 */
internal fun List<Project>.byRisk(checks: Map<String, CopyRemovalCheck>): Pair<List<Project>, Int> {
    val known = all { copy ->
        val check = checks[copy.name] ?: return@all false
        val s = check.snapshot
        !check.pending && (check.isUnknown || s?.isRepo == false || s?.onlyHere?.head != null)
    }
    if (!known) return this to 0
    val (risky, rest) = partition { checks.getValue(it.name).lost(merged = true).isNotEmpty() }
    val (unknown, safe) = rest.partition { checks.getValue(it.name).isUnknown }
    return risky + unknown + safe to risky.size + unknown.size
}

@Composable
internal fun mergedRemovalTitle(total: Int): String =
    pluralStringResource(R.plurals.remove_merged_title, total, total)

/**
 * What removing [copies] deletes, with what is still uncommitted in each. Their pull
 * requests have merged, so commits a squash left off the base aren't lost and go unsaid.
 */
@Composable
internal fun mergedRemovalMessage(
    copies: List<Project>,
    checks: Map<String, CopyRemovalCheck>,
    copyScripts: Map<String, CopyScripts>
): String {
    copies.singleOrNull()?.let { copy ->
        return copyRemovalMessage(copy, checks[copy.name], copyScripts.cleanup(copy), merged = true)
    }
    val (sorted, atRisk) = copies.byRisk(checks)
    val lines = sorted.map { copy ->
        val name = if (copy.worktree) {
            stringResource(R.string.merged_copy_worktree, copy.label, copy.lpmBranch)
        } else {
            copy.label
        }
        val check = checks[copy.name]
        val lost = check?.lost(merged = true).orEmpty().map { unsavedWorkText(it) }
        val work = lost.joinToString(", ")
        val left = when {
            check?.isUnknown != true -> work
            work.isEmpty() -> stringResource(R.string.merged_copy_unchecked)
            else -> stringResource(R.string.merged_copy_unchecked_last_seen, work)
        }
        stringResource(
            R.string.project_remove_bullet,
            if (left.isEmpty()) name else "$name: $left"
        )
    }
    val scripts = copies.mapNotNull(copyScripts::cleanup).filter { it.isNotEmpty() }.distinct()
    val count = when {
        atRisk == 0 -> null

        copies.any { checks[it.name]?.isUnknown == true } ->
            pluralStringResource(
                R.plurals.merged_remove_may_have,
                atRisk,
                atRisk,
                copies.size
            )

        else -> pluralStringResource(R.plurals.merged_remove_at_risk, atRisk, atRisk, copies.size)
    }
    return listOfNotNull(
        pluralStringResource(R.plurals.merged_remove_message, copies.size, copies.size),
        (listOfNotNull(count) + lines).joinToString("\n"),
        scripts.takeIf { it.isNotEmpty() }
            ?.let { stringResource(R.string.merged_remove_cleanup, it.joinToString(", ")) },
        stringResource(R.string.project_remove_checking)
            .takeIf { copies.any { checks[it.name]?.pending != false } }
    ).joinToString("\n\n")
}
