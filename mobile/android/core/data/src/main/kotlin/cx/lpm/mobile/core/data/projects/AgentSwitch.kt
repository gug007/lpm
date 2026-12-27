package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.model.AgentSwitchGroup
import cx.lpm.mobile.core.model.AgentTabFacts
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.SwitchListed
import cx.lpm.mobile.core.model.agentSwitchGroups
import cx.lpm.mobile.core.model.projectAgentList
import cx.lpm.mobile.core.model.projectAgentRows
import cx.lpm.mobile.core.model.withTabFacts

/** Pinned projects first, then the list's own order, then any project it leaves out. */
fun ProjectsState.projectsInListOrder(): List<Project> {
    val listed = sidebarItems().flatMap { item ->
        when (item) {
            is SidebarItem.ProjectItem -> listOf(item.row.project)
            is SidebarItem.Folder -> item.rows.map { it.project }
            is SidebarItem.Machine -> emptyList()
        }
    }
    return (pinnedProjects + listed + projects).distinctBy { it.name }
}

/**
 * A project's agents as the projects list shows them: with its seen ones from a Mac
 * that archives agents ([archives]), less those an archive waiting on its undo hides,
 * and what its tabs say of them ([facts]).
 */
fun ProjectsState.listedAgentRows(
    project: Project,
    now: Long,
    titles: Map<String, String>,
    archives: Boolean,
    facts: AgentTabFacts = AgentTabFacts.None
): List<ProjectAgentRow> = if (archives) {
    projectAgentList(project, now, titles, archivingAgentKeys(project.name))
} else {
    projectAgentRows(project, now, titles)
}.withTabFacts(project.scheduledPanes, facts)

/**
 * Whether an agent reports on a tab other than [terminalId] of [project]: all the chat
 * title needs to offer its menu, without building the menu on every state change.
 */
fun ProjectsState.hasOtherAgent(project: String, terminalId: String): Boolean = projectsLoaded &&
    projects.any { p ->
        (p.statusEntries + p.seenEntries).any {
            it.paneID.isNotEmpty() && !(p.name == project && it.paneID == terminalId)
        }
    }

/**
 * The live Mac's agents, grouped as the chat title's menu lists them, the projects in
 * the list's order. [tabTitles] is each project's terminal id → its tab's name,
 * [archives] whether the Mac keeps seen agents, which are listed too, and [facts] what
 * each project's tabs say of theirs.
 */
fun ProjectsState.agentSwitchGroups(
    now: Long,
    tabTitles: Map<String, Map<String, String>>,
    archives: Boolean,
    facts: Map<String, AgentTabFacts> = emptyMap()
): List<AgentSwitchGroup> {
    if (!projectsLoaded) return emptyList()
    val listed = projectsInListOrder().filter { it.hasAgentStatus }.map { project ->
        SwitchListed(
            project.name,
            project.label.ifEmpty { project.name },
            listedAgentRows(
                project,
                now,
                tabTitles[project.name].orEmpty(),
                archives,
                facts[project.name] ?: AgentTabFacts.None
            )
        )
    }
    return agentSwitchGroups(listed)
}
