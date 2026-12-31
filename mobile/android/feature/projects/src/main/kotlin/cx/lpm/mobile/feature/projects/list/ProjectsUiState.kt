package cx.lpm.mobile.feature.projects.list

import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.data.link.ConnectionIssue
import cx.lpm.mobile.core.data.link.LinkStatusLine
import cx.lpm.mobile.core.data.link.MacReach
import cx.lpm.mobile.core.data.link.QueuedAction
import cx.lpm.mobile.core.data.machines.MachineSection
import cx.lpm.mobile.core.data.prefs.NotificationPrefs
import cx.lpm.mobile.core.data.prefs.ProjectNotifyLevel
import cx.lpm.mobile.core.data.projects.DuplicateProgress
import cx.lpm.mobile.core.data.projects.PendingAgentArchive
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.SidebarItem
import cx.lpm.mobile.core.data.projects.SidebarRow
import cx.lpm.mobile.core.data.projects.archivingAgentKeys
import cx.lpm.mobile.core.data.projects.listedAgentRows
import cx.lpm.mobile.core.data.projects.pinnedProjects
import cx.lpm.mobile.core.data.projects.sidebarItems
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentTabFacts
import cx.lpm.mobile.core.model.AppTip
import cx.lpm.mobile.core.model.AutomationAtWork
import cx.lpm.mobile.core.model.CopyScripts
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.FoldedAgents
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.ProjectFolder
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.WorkStatusChoice
import cx.lpm.mobile.core.model.foldSeenAgents
import cx.lpm.mobile.core.model.projectAgentList
import cx.lpm.mobile.core.model.projectAgentRows
import cx.lpm.mobile.core.model.withTabFacts
import cx.lpm.mobile.core.ui.AgentAsk
import java.time.Instant

data class ProjectsUiState(
    val title: MacTitleState = MacTitleState(),
    val macs: List<MacChoice> = emptyList(),
    val demoMode: Boolean = false,
    val linkReady: Boolean = false,
    val rows: List<ProjectsListRow> = emptyList(),
    /** The Mac's pins there is a project for, above the list as a way back to each. */
    val pinned: List<ProjectsListRow.ProjectEntry> = emptyList(),
    /** The tip at the top of the list, while there is one to show. */
    val tip: AppTip? = null,
    /** No projects at all: something takes the list's place. */
    val listIsEmpty: Boolean = true,
    /** False until the first list arrives: a skeleton, not "No projects". */
    val loaded: Boolean = false,
    /** A connection problem worth showing in place of an empty list. */
    val issue: ConnectionIssue? = null,
    /** When the saved list on screen was last live, once a reconnect drags on. */
    val listAge: Instant? = null,
    /** What the Mac is, bare ("Mac", "PC"). */
    val macNoun: String = "Mac",
    /**
     * The Mac is up but refuses this phone ([RepairFooter.mac] names it): there's
     * nothing to wait for until it's paired again.
     */
    val repairFooter: RepairFooter? = null,
    val folders: List<ProjectFolder> = emptyList(),
    val duplicateDefaults: DuplicateOptions = DuplicateOptions(),
    /** The Mac keeps a project's About: Duplicate asks for one and the menu edits it. */
    val canEditAbout: Boolean = false,
    val canPromptEachCopy: Boolean = false,
    /** Every project as the Mac lists it, for what Duplicate's own-ports switch shows. */
    val projects: List<Project> = emptyList(),
    /** The Mac gives each copy its own ports when Duplicate's switch says so. */
    val canSetCopyPorts: Boolean = false,
    val canSetCopyScripts: Boolean = false,
    /** project → the scripts its copies run, once read. */
    val copyScripts: Map<String, CopyScripts> = emptyMap(),
    val duplicateProgress: DuplicateProgress? = null,
    val workStatusMenu: List<WorkStatusChoice> = emptyList(),
    /** Agents archived here, held back behind Undo for a few seconds. */
    val pendingArchive: PendingAgentArchive? = null,
    /** Felt when the Mac turns down an answer picked from an agent's question. */
    val dialogFeedback: HapticCue? = null,
    /** The agents in [rows] waiting on the user, but for the one whose tab is on screen. */
    val asks: List<ProjectAsk> = emptyList(),
    /** The questions docked at the list's ends stay folded to one line. */
    val askDockFolded: Boolean = false
)

data class RepairFooter(val device: String, val mac: String)

/** The title: the live Mac's name, or how many computers are listed, over how the phone reaches it. */
data class MacTitleState(
    val name: String = "Mac",
    val status: LinkStatusLine = LinkStatusLine("", LinkStatusLine.Tone.Waiting),
    /** "2 waiting" or "Details" after the status words. */
    val detail: MacTitleDetail? = null,
    /** How many computers the list shows, the live Mac among them. */
    val shownCount: Int = 1
)

sealed interface MacTitleDetail {
    data class Waiting(val count: Int) : MacTitleDetail

    data object Details : MacTitleDetail
}

/** One saved Mac in the switcher, and whether it answers right now. */
data class MacChoice(
    val id: String,
    val name: String,
    val active: Boolean,
    /** Ticked in the menu: the list shows it. */
    val shown: Boolean,
    val linuxHost: Boolean,
    val status: MacStatus
)

sealed interface MacStatus {
    /** The live Mac: its own status line. */
    data class Live(val text: String) : MacStatus

    data class Reach(val reach: MacReach?, val lastConnected: Instant?) : MacStatus
}

/**
 * One row of the projects list: a project (with its terminal deck), a folder, or one
 * of the live Mac's machines with its projects under it.
 */
sealed interface ProjectsListRow {
    val key: String

    /** A row of a machine's own card, under the live Mac's projects. */
    val onMachine: Boolean get() = this is MachineEntry || this is MachineProjectEntry

    /** The agents waiting on the user in its deck, or folded away under it. */
    val waiting: List<ProjectAsk>

    data class ProjectEntry(
        val project: Project,
        val indented: Boolean,
        val pending: Boolean,
        val stale: Boolean,
        val queued: List<QueuedAction>,
        val agents: List<ProjectAgentRow>,
        /** The folder it sits in, so its menu can skip that one and offer "No folder". */
        val folderId: String?,
        /** How many seen agents fold into the line under [agents]; 0 for no line. */
        val foldedSeen: Int = 0,
        val seenExpanded: Boolean = false,
        /** The Mac archives agents: a finished one swipes to archive and marks unread once seen. */
        val archivable: Boolean = false,
        /** The Mac keeps finished agents as seen once opened, so a new one can be marked seen. */
        val keepsFinished: Boolean = false,
        /** The Mac marks a paused agent finished: a paused row's menu offers it. */
        val finishesPaused: Boolean = false,
        /** Pinned on the Mac; null when the Mac doesn't pin projects (no menu row). */
        val pinned: Boolean? = null,
        /** A row of the Pinned section: a way back, so its agents stay in its place below. */
        val pinLink: Boolean = false,
        /**
         * The question each waiting agent asks, once the Mac has read one, by status key;
         * null when the live Mac doesn't read waiting agents' dialogs.
         */
        val asks: Map<String, AgentAsk>? = null,
        /** The project's tabs, once the live Mac has listed them. */
        val tabs: List<TerminalInfo> = emptyList(),
        /** What stands under each stopped agent, by status key. */
        val problems: Map<String, AgentProblem> = emptyMap(),
        /** The automations at work in it, or in a run's copy listed as it. */
        val automations: List<AutomationAtWork> = emptyList(),
        /** How much of it this phone hears; null on a copy, which follows its original. */
        val notify: ProjectNotifyLevel? = null,
        /** Notifications are on at all in Settings. */
        val notifyEnabled: Boolean = true
    ) : ProjectsListRow {
        override val key: String get() = (if (pinLink) "pin:" else "p:") + project.name

        override val waiting: List<ProjectAsk>
            get() = if (stale || pinLink) {
                emptyList()
            } else {
                waitingAsks(key, project, machine = null, agents, asks)
            }
    }

    data class FolderEntry(
        val folder: ProjectFolder,
        val count: Int,
        val expanded: Boolean,
        /** The agents its members hold while it is shut, for the list's end lines. */
        val foldedAgents: List<EdgeTone> = emptyList(),
        override val waiting: List<ProjectAsk> = emptyList(),
        /** What those agents need, for the line under its name while it is shut. */
        val rollup: FolderRollup = FolderRollup()
    ) : ProjectsListRow {
        override val key: String get() = "g:" + folder.id
    }

    /** A machine's header: which machine it is and whether it is on this phone yet. */
    data class MachineEntry(
        val slug: String,
        val name: String,
        val linuxHost: Boolean,
        val detail: MachineDetail?,
        /** How many projects it has; null when the Mac didn't list them. */
        val count: Int?,
        /** A Mac too old to list a machine's projects still gets you there: "Open". */
        val opensOnlyBySwitching: Boolean,
        val canOpen: Boolean,
        val expanded: Boolean,
        /** The agents its projects hold while it is shut, for the list's end lines. */
        val foldedAgents: List<EdgeTone> = emptyList(),
        override val waiting: List<ProjectAsk> = emptyList(),
        /** Why it isn't answering, or only slowly; takes [detail]'s place. */
        val trouble: MachineTroubleEntry? = null,
        /** Something under it to fold away. */
        val folds: Boolean = !opensOnlyBySwitching
    ) : ProjectsListRow {
        override val key: String get() = "m:$slug"
    }

    /** A machine's project, opened in a session of its own while this Mac stays live. */
    data class MachineProjectEntry(
        val slug: String,
        val project: Project,
        val agents: List<ProjectAgentRow>,
        val canOpen: Boolean,
        val stale: Boolean,
        /** Last seen on a machine that isn't connected: only its name shows. */
        val away: Boolean = false
    ) : ProjectsListRow {
        override val key: String get() = "m:$slug/" + project.name

        override val waiting: List<ProjectAsk>
            get() = if (canOpen) {
                waitingAsks(key, project, slug, agents, asks = null)
            } else {
                emptyList()
            }
    }
}

/** A machine's trouble as its header says it, with the [step] this phone has a button for. */
data class MachineTroubleEntry(
    val trouble: MachineTrouble,
    /** Not connected, rather than slow. */
    val away: Boolean,
    val step: MachineTrouble.Step? = null,
    val stepEnabled: Boolean = true,
    /** When its listed projects were last live. */
    val lastSeen: Instant? = null,
    /** The live Mac's name, for what can only be fixed on it. */
    val mac: String? = null,
    val macNoun: String = "Mac",
    /** What to check on it after a wake got no answer. */
    val wakeHint: WakeHint? = null
)

/** Why a computer may not have woken, by what its system has to set. */
enum class WakeHint { Mac, Other }

/** The line under a machine's name. */
sealed interface MachineDetail {
    /** Sits beside the machine's name; a longer one goes under it. */
    val fitsBesideName: Boolean get() = true

    data object OpensThroughMac : MachineDetail

    /** Opened through the Mac, pairing with it directly right now. */
    data object ConnectingDirectly : MachineDetail

    /** Opened through the Mac, and why pairing with it directly didn't work. */
    data class ThroughMac(val why: Why, val message: String = "") : MachineDetail {
        enum class Why { Failed, Revoked, NeedsUpdate }

        override val fitsBesideName: Boolean get() = false
    }

    data object Adding : MachineDetail

    data class Failed(val message: String) : MachineDetail {
        override val fitsBesideName: Boolean get() = false
    }

    data object NotOnPhone : MachineDetail

    data object Revoked : MachineDetail

    data object NeedsUpdate : MachineDetail

    /** A machine saved here, still finding it (Show All Machines). */
    data object Connecting : MachineDetail
}

/** What the list rows are built from besides the projects themselves. */
data class RowInputs(
    val terminalTitles: Map<String, Map<String, String>> = emptyMap(),
    /** Each project's tabs, and what they say of the agents on them. */
    val tabs: Map<String, List<TerminalInfo>> = emptyMap(),
    val tabFacts: Map<String, AgentTabFacts> = emptyMap(),
    val problems: ProblemInputs = ProblemInputs(),
    val queued: List<QueuedAction> = emptyList(),
    val stale: Boolean = false,
    /**
     * Folder id (or `m:<slug>` for a machine, `s:<project>` for a project's folded seen
     * agents) → open or shut, where toggled on this phone.
     */
    val expanded: Map<String, Boolean> = emptyMap(),
    val now: Long = 0,
    /** The live Mac's machines, each at its `peer:` slot. */
    val machines: List<MachineSection> = emptyList(),
    val activeMacId: String? = null,
    val macName: String? = null,
    val macNoun: String = "Mac",
    /** The live Mac answers, so it can take a step on one of its machines. */
    val linkReady: Boolean = false,
    /** The Mac archives agents and lists the seen ones it keeps. */
    val archivable: Boolean = false,
    /** The Mac marks a paused agent finished (`finishPaused`). */
    val finishesPaused: Boolean = false,
    /** The Mac pins projects: rows offer Pin to top / Unpin. */
    val canPin: Boolean = false,
    /** What the live Mac read off its waiting agents' terminals; null when it can't. */
    val dialogs: AgentDialogState? = null,
    /** The live Mac writes answers in its dialogs' text boxes. */
    val dialogInput: Boolean = false,
    /** It moves through a question form's tabs. */
    val dialogForm: Boolean = false,
    /** The automations at work, by the project they show under. */
    val automations: Map<String, List<AutomationAtWork>> = emptyMap(),
    val notify: NotificationPrefs = NotificationPrefs()
)

/**
 * The projects list, arranged like the desktop sidebar: folders (open unless the
 * Mac saved them collapsed or the user shut them here) with their members indented,
 * each project followed by the agents it has going.
 */
fun ProjectsState.listRows(inputs: RowInputs): List<ProjectsListRow> {
    val machines = inputs.machines.associateBy { it.id }
    // Each machine lists as a card of its own under the live Mac's projects, in
    // the order the sidebar had them.
    val (machineItems, ownItems) = sidebarItems(inputs.machines.map { it.id })
        .partition { it is SidebarItem.Machine }
    return (ownItems + machineItems).flatMap { item ->
        when (item) {
            is SidebarItem.ProjectItem -> listOf(projectEntry(item.row, indented = false, inputs))

            is SidebarItem.Folder -> {
                val open = inputs.expanded[item.folder.id] ?: !item.folder.collapsed
                val header = ProjectsListRow.FolderEntry(
                    folder = item.folder,
                    count = item.rows.count { !it.isChild },
                    expanded = open,
                    foldedAgents = if (open) emptyList() else item.rows.foldedAgents(inputs),
                    rollup = if (open) FolderRollup() else rollup(item.rows, inputs)
                )
                header.over(item.rows.map { projectEntry(it, indented = true, inputs) })
            }

            is SidebarItem.Machine -> machines[item.slug]?.let {
                machineListRows(it, inputs)
            }.orEmpty()
        }
    }
}

/** The agents a shut folder or machine speaks for at the ends of the list. */
internal fun List<SidebarRow>.foldedAgents(inputs: RowInputs): List<EdgeTone> = flatMap { row ->
    val limits = inputs.tabFacts[row.project.name]?.limits.orEmpty()
    projectAgentRows(row.project, inputs.now, emptyMap())
        .withTabFacts(emptyList(), AgentTabFacts(limits = limits))
        .flatMap { it.edgeStates }
}

private fun ProjectsState.rollup(rows: List<SidebarRow>, inputs: RowInputs): FolderRollup =
    FolderRollup.of(
        rows.flatMap { row ->
            val facts = inputs.tabFacts[row.project.name] ?: AgentTabFacts.None
            listedAgentRows(row.project, inputs.now, emptyMap(), inputs.archivable, facts)
        },
        automations = rows.flatMap { inputs.automations[it.project.name].orEmpty() }
    )

/** This folder's rows with its [members] under it, or shut, standing for those waiting in them. */
private fun ProjectsListRow.FolderEntry.over(members: List<ProjectsListRow>) =
    if (expanded) listOf(this) + members else listOf(copy(waiting = members.foldedInto(key)))

/** The asks of rows folded away under the header [key], which stands for them in the list. */
internal fun List<ProjectsListRow>.foldedInto(key: String): List<ProjectAsk> =
    flatMap { it.waiting }.map { it.copy(row = key) }

/** The Pinned section: each pinned project there is, in pinned order. */
fun ProjectsState.pinnedRows(inputs: RowInputs): List<ProjectsListRow.ProjectEntry> =
    pinnedProjects.map {
        projectEntry(SidebarRow(it, isChild = false), indented = false, inputs).copy(pinLink = true)
    }

private fun ProjectsState.projectEntry(
    row: SidebarRow,
    indented: Boolean,
    inputs: RowInputs
): ProjectsListRow.ProjectEntry {
    val name = row.project.name
    val titles = inputs.terminalTitles[name].orEmpty()
    val expanded = inputs.expanded["s:$name"] == true
    val tabs = inputs.tabs[name].orEmpty()
    val facts = inputs.tabFacts[name] ?: AgentTabFacts.None
    val listed = listedAgentRows(row.project, inputs.now, titles, inputs.archivable, facts)
    val agents = if (inputs.archivable) {
        foldSeenAgents(listed, seenAgentsShown, expanded)
    } else {
        FoldedAgents(listed, 0)
    }
    return ProjectsListRow.ProjectEntry(
        project = row.project,
        indented = indented,
        pending = name in pendingRun,
        stale = inputs.stale,
        queued = inputs.queued.filter { it.project == name },
        agents = agents.rows,
        folderId = groups.firstOrNull { name in it.members }?.id,
        foldedSeen = agents.folded,
        seenExpanded = expanded,
        archivable = inputs.archivable,
        keepsFinished = inputs.archivable && keepFinishedAgents,
        finishesPaused = inputs.finishesPaused,
        pinned = if (inputs.canPin) name in pins else null,
        asks = inputs.dialogs?.let { agents.rows.asks(it, inputs.dialogInput, inputs.dialogForm) },
        tabs = tabs,
        problems = agents.rows.problems(tabs, inputs.problems),
        automations = inputs.automations[name].orEmpty(),
        notify = if (row.project.isDuplicate) null else inputs.notify.level(name),
        notifyEnabled = inputs.notify.enabled
    )
}
