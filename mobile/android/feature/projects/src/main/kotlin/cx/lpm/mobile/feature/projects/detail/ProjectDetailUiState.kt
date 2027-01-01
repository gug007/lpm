package cx.lpm.mobile.feature.projects.detail

import cx.lpm.mobile.core.data.link.LinkStatusLine
import cx.lpm.mobile.core.data.link.QueuedAction
import cx.lpm.mobile.core.data.projects.DuplicateProgress
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.terminals.PendingTabClose
import cx.lpm.mobile.core.data.tips.firstOpen
import cx.lpm.mobile.core.model.AgentTabFacts
import cx.lpm.mobile.core.model.AppTip
import cx.lpm.mobile.core.model.GitChecks
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.PrDiscussion
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.core.model.Service
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.WaitingPr
import cx.lpm.mobile.core.model.agentRowsByTerminal
import cx.lpm.mobile.core.model.crashedServices
import cx.lpm.mobile.core.model.endedServices
import cx.lpm.mobile.core.model.isUp
import cx.lpm.mobile.core.model.liveServiceNames
import cx.lpm.mobile.core.model.projectAgentRows
import cx.lpm.mobile.core.model.restartingServices
import cx.lpm.mobile.core.model.withTabFacts
import java.time.Instant

/** One terminal tab and what the agent in it reports (null for a plain shell). */
data class TabEntry(val terminal: TerminalInfo, val agent: ProjectAgentRow?)

/**
 * One configured service, whether it runs, and whether a toggle is out for it.
 * [ended] says how it ended while its pane is still open; null when it runs or never
 * started.
 */
data class ServiceEntry(
    val service: Service,
    val running: Boolean,
    val pending: Boolean,
    val ended: Service? = null,
    /** Why the Mac refused to start it, until the next try. */
    val refused: String? = null
)

/** The line over the title: the project's state, or the link's while it's down. */
sealed interface DetailSubtitle {
    data object Running : DetailSubtitle

    data object Stopped : DetailSubtitle

    data object InvalidConfiguration : DetailSubtitle

    /** Started services that crashed, named with how ("web exited with code 1"). */
    data class Crashed(val services: List<Service>) : DetailSubtitle

    /** Crashed services the Mac is starting again ("Starting again: web"). */
    data class Restarting(val services: List<Service>) : DetailSubtitle

    data class Link(val line: LinkStatusLine) : DetailSubtitle
}

/** The agent tabs kept from before, while the Mac is away: when they were last live. */
data class SavedTabs(val tabs: List<TerminalInfo>, val lastSeen: Instant?, val macLabel: String)

data class ProjectDetailUiState(
    val project: Project? = null,
    /** The status a person set leads the name, as in the projects list. */
    val title: String = "",
    val subtitle: DetailSubtitle? = null,
    /** The working tree's changes, under the title. */
    val git: GitSnapshot? = null,
    val gitLoading: Boolean = false,
    /** How the branch stands on CI, from a Mac that answers `gitChecks`. */
    val checks: GitChecks? = null,
    /** All pushed, with commits the main branch lacks, and no pull request made for it. */
    val readyForPr: Boolean = false,
    /** What reviewers wrote on the branch's pull request, once there's something. */
    val review: PrDiscussion? = null,
    /** The repository's open issues, where the Mac can start an agent on one. */
    val issues: List<RepoIssue>? = null,
    /** The pull requests asking for your review, once there are some. */
    val waiting: List<WaitingPr>? = null,
    /** The Mac answers (or it's the demo). */
    val live: Boolean = true,
    /** Starts, stops and runs tapped while the Mac was away, waiting for it. */
    val queued: List<QueuedAction> = emptyList(),
    /** Null until the tab list loads: a skeleton, not "No Terminals". */
    val tabs: List<TabEntry>? = null,
    /** Stands in for [tabs] while the Mac is away and they aren't known. */
    val saved: SavedTabs? = null,
    /** A new tab is on its way: a placeholder row, and New tab waits. */
    val creating: Boolean = false,
    val services: List<ServiceEntry> = emptyList(),
    /** The Mac restarts and stops services outright (`serviceRestart`). */
    val canStopServices: Boolean = false,
    /** A Start/Stop is out for the whole project: Stop all waits. */
    val stopping: Boolean = false,
    /** The project has background runs listed under its services. */
    val hasBackgroundRuns: Boolean = false,
    /** The Mac starts agents in new tabs, so New tab asks what the tab starts with. */
    val canLaunchAgents: Boolean = false,
    /** The Mac takes the tab menu's fork / title / close-others (`tabMenu`). */
    val canUseTabMenu: Boolean = false,
    /** The computer Show on names, when it can bring a tab forward (`revealTab`). */
    val revealTabPlace: String? = null,
    /** The projects a tab here can move to, on the same Mac (`moveTab`). */
    val moveDestinations: List<Project> = emptyList(),
    /** The Mac lets a tab's agent finish before it closes it (`closeWhenDone`). */
    val canCloseWhenDone: Boolean = false,
    /** The Mac continues a tab's conversation in another agent (`continueInAgent`). */
    val canContinueInAgent: Boolean = false,
    /** A tab closed here that Undo can still bring back. */
    val pendingClose: PendingTabClose? = null,
    /** The name of what was just deleted from its config, while Undo is offered. */
    val deleted: String? = null,
    /** Copies being made, of this project or another. */
    val duplicateProgress: DuplicateProgress? = null,
    /** The first tip this screen has something to point at, at the top of the list. */
    val tip: AppTip? = null
) {
    val runningServices: Int get() = services.count { it.running }

    /** Stop all, while the project runs. */
    val canStopAll: Boolean get() = project?.running == true

    /** The placeholder adding the folder wrote, while it's the only service. */
    val placeholder: Service? get() = project?.takeIf { it.configError == null }?.placeholderService

    /** Nothing to list at all: the screen offers a new terminal instead. */
    val isEmpty: Boolean
        get() = tabs != null && tabs.isEmpty() && !creating && services.isEmpty() &&
            !hasBackgroundRuns && project?.repoConfigError == null &&
            project?.unfinishedSync == null && project?.setup == null &&
            project?.folderGone == null

    /** Behind "No Terminals" or the config error there's no list for usage to follow. */
    val showsUsage: Boolean get() = !isEmpty && project?.configError == null

    /** The To-dos section under the tabs, once they're in. */
    val showsTodos: Boolean
        get() = tabs != null && !isEmpty && project?.configError == null

    /** The Git section under the tabs, once they're in and the folder is a repository. */
    val showsGit: Boolean
        get() = tabs != null && !isEmpty && project?.configError == null && git?.isRepo == true

    /** The tree has uncommitted changes: the title opens them. */
    val hasChanges: Boolean get() = git?.files.orEmpty().isNotEmpty()
}

/** What the project screen reads besides the projects list. */
data class DetailInputs(
    val terminals: List<TerminalInfo>? = null,
    val saved: SavedTabs? = null,
    val creating: Boolean = false,
    val hasBackgroundRuns: Boolean = false,
    /** The Mac answers (or it's the demo): the title shows the project's state. */
    val live: Boolean = true,
    val statusLine: LinkStatusLine? = null,
    val git: GitSnapshot? = null,
    val gitLoading: Boolean = false,
    val checks: GitChecks? = null,
    val readyForPr: Boolean = false,
    val discussion: PrDiscussion? = null,
    val issues: List<RepoIssue>? = null,
    val waiting: List<WaitingPr>? = null,
    val queued: List<QueuedAction> = emptyList(),
    val canStopServices: Boolean = false,
    val canLaunchAgents: Boolean = false,
    val canUseTabMenu: Boolean = false,
    val revealTabPlace: String? = null,
    val canMoveTabs: Boolean = false,
    val canCloseWhenDone: Boolean = false,
    val canContinueInAgent: Boolean = false,
    val pendingClose: PendingTabClose? = null,
    val now: Long = 0,
    /** What the tabs say of the agents on them. */
    val tabFacts: AgentTabFacts = AgentTabFacts.None,
    /** The ids of the tips closed on this phone. */
    val closedTips: Set<String> = emptySet()
)

/**
 * A project's tabs, services and title from the session's stores. A visited
 * machine's project shows as the live Mac lists it ([listed]) until the machine answers.
 */
fun ProjectsState.detail(
    name: String,
    inputs: DetailInputs,
    listed: Project? = null
): ProjectDetailUiState {
    // While the Mac is away an empty list is no answer either: lpm may be
    // restarting, and it brings the tabs back once it's up.
    val terminals = inputs.terminals?.takeIf { it.isNotEmpty() || inputs.live }
    val project =
        project(name) ?: listed ?: return ProjectDetailUiState(
            live = inputs.live,
            queued = inputs.queued,
            tabs = terminals?.map { TabEntry(it, null) },
            saved = inputs.saved.takeIf { terminals == null },
            hasBackgroundRuns = inputs.hasBackgroundRuns,
            canLaunchAgents = inputs.canLaunchAgents,
            canUseTabMenu = inputs.canUseTabMenu,
            revealTabPlace = inputs.revealTabPlace,
            canCloseWhenDone = inputs.canCloseWhenDone,
            canContinueInAgent = inputs.canContinueInAgent,
            pendingClose = inputs.pendingClose,
            deleted = heldDelete?.label
        )
    val agents = agentRowsByTerminal(
        projectAgentRows(project, inputs.now, emptyMap())
            .withTabFacts(project.scheduledPanes, inputs.tabFacts)
    )
    // One that ended keeps its place among the started services until restarted or stopped.
    val running = project.liveServiceNames
    val ended = project.endedServices
    val crashed = project.crashedServices
    val restarting = project.restartingServices
    val toggles = pendingServiceToggle[name].orEmpty()
    val mark = project.workStatus?.displayEmoji.orEmpty()
    return ProjectDetailUiState(
        project = project,
        title = if (mark.isEmpty()) project.label else "$mark ${project.label}",
        live = inputs.live,
        git = inputs.git,
        gitLoading = inputs.gitLoading,
        checks = inputs.checks,
        readyForPr = inputs.readyForPr,
        review = inputs.discussion?.takeIf { d ->
            d.number == inputs.checks?.pr?.number && d.comments.isNotEmpty()
        },
        issues = inputs.issues,
        waiting = inputs.waiting?.takeIf { it.isNotEmpty() },
        subtitle = when {
            !inputs.live && inputs.statusLine != null -> DetailSubtitle.Link(inputs.statusLine)
            project.configError != null -> DetailSubtitle.InvalidConfiguration
            crashed.isNotEmpty() -> DetailSubtitle.Crashed(crashed)
            restarting.isNotEmpty() -> DetailSubtitle.Restarting(restarting)
            project.isUp -> DetailSubtitle.Running
            else -> DetailSubtitle.Stopped
        },
        queued = inputs.queued,
        tabs = terminals?.map { TabEntry(it, agents[it.id]) },
        saved = inputs.saved.takeIf { terminals == null },
        creating = inputs.creating,
        services = project.allServices.map {
            ServiceEntry(
                it,
                running = it.name in running,
                pending = it.name in toggles,
                ended = ended[it.name],
                refused = startRefusals[name]?.get(it.name)
            )
        },
        canStopServices = inputs.canStopServices,
        stopping = name in pendingRun,
        hasBackgroundRuns = inputs.hasBackgroundRuns,
        canLaunchAgents = inputs.canLaunchAgents,
        canUseTabMenu = inputs.canUseTabMenu,
        revealTabPlace = inputs.revealTabPlace,
        moveDestinations = if (inputs.canMoveTabs && !project.isRemote) {
            projects.filter { it.name != name && !it.isRemote }.sortedBy { it.label.lowercase() }
        } else {
            emptyList()
        },
        canCloseWhenDone = inputs.canCloseWhenDone,
        canContinueInAgent = inputs.canContinueInAgent,
        pendingClose = inputs.pendingClose,
        deleted = heldDelete?.label,
        duplicateProgress = duplicateProgress,
        // None until the tabs have loaded, so the actions tip doesn't flash before the tab tip.
        tip = terminals?.let { tabs ->
            inputs.closedTips.firstOpen(
                listOfNotNull(
                    AppTip.TabMenu.takeIf { tabs.isNotEmpty() },
                    AppTip.Actions.takeIf { project.actions.isNotEmpty() },
                    AppTip.Review.takeIf { inputs.git?.files.orEmpty().isNotEmpty() }
                )
            )
        }
    )
}
