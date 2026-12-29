package cx.lpm.mobile.feature.usage.stats

import cx.lpm.mobile.core.model.UsageBreakdown

/** The row that adds up every project no longer in lpm. */
internal const val REMOVED_PROJECTS = "Removed projects"

private const val REMOVED_PREFIX = "$REMOVED_PROJECTS/"

/**
 * One line of the Stats screen's projects (iOS `UsageProjectRow`): a project with its
 * copies added to it, or every removed project together (the desktop's
 * `projectsPanelRows.ts` and `statsGroups.ts`).
 */
data class UsageProjectRow(
    val key: String,
    val label: String,
    val tokens: Long,
    val sessions: Int,
    /** What was added to it, the busiest first. */
    val copies: List<UsageProjectRow> = emptyList()
) {
    val isRemoved: Boolean get() = key == REMOVED_PROJECTS
}

/** A removed project's name, or null for one that is still in lpm. */
internal fun removedProjectName(project: String): String? =
    project.takeIf { it.startsWith(REMOVED_PREFIX) }?.removePrefix(REMOVED_PREFIX)

/** The row a project's usage is added to: a copy's is its original's. */
private fun projectGroup(project: String, copies: Map<String, String>): String =
    if (removedProjectName(project) == null) copies[project] ?: project else REMOVED_PROJECTS

/** How many projects these are: a copy is part of its original. */
internal fun usageProjectCount(projects: List<UsageBreakdown>, copies: Map<String, String>): Int =
    projects.mapTo(mutableSetOf()) { copies[it.key] ?: it.key }.size

private val busiest = compareByDescending(UsageProjectRow::tokens).thenBy { it.key }

/** The projects, the busiest first and the removed ones last. */
internal fun usageProjectRows(
    projects: List<UsageBreakdown>,
    copies: Map<String, String>
): List<UsageProjectRow> = projects
    .filter { it.tokens.totalTokens > 0 }
    .groupBy { projectGroup(it.key, copies) }
    .map { (key, members) ->
        UsageProjectRow(
            key = key,
            label = members.firstOrNull { it.key == key }?.label ?: key,
            tokens = members.sumOf { it.tokens.totalTokens },
            sessions = members.sumOf { it.sessions },
            copies = members.filter { it.key != key }.map {
                UsageProjectRow(
                    it.key,
                    removedProjectName(it.key) ?: it.label,
                    it.tokens.totalTokens,
                    it.sessions
                )
            }.sortedWith(busiest)
        )
    }
    .sortedWith(compareBy(UsageProjectRow::isRemoved).then(busiest))
