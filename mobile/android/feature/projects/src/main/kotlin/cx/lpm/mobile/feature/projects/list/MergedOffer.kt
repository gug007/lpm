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
    val lines = copies.map { copy ->
        val name = if (copy.worktree) {
            stringResource(R.string.merged_copy_worktree, copy.label, copy.lpmBranch)
        } else {
            copy.label
        }
        val left = checks[copy.name]?.snapshot?.let { unsavedWork(it, merged = true) }.orEmpty()
            .map { unsavedWorkText(it) }
        stringResource(
            R.string.project_remove_bullet,
            if (left.isEmpty()) name else "$name: ${left.joinToString(", ")}"
        )
    }
    val scripts = copies.mapNotNull(copyScripts::cleanup).filter { it.isNotEmpty() }.distinct()
    return listOfNotNull(
        pluralStringResource(R.plurals.merged_remove_message, copies.size, copies.size),
        lines.joinToString("\n"),
        scripts.takeIf { it.isNotEmpty() }
            ?.let { stringResource(R.string.merged_remove_cleanup, it.joinToString(", ")) },
        stringResource(R.string.project_remove_checking)
            .takeIf { copies.any { checks[it.name]?.checking == true } }
    ).joinToString("\n\n")
}
