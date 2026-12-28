package cx.lpm.mobile.feature.projects.list

import cx.lpm.mobile.core.data.projects.MergedCopiesState
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.offeredToRemove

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
