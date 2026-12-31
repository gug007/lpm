package cx.lpm.mobile.feature.projects.list

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.agents.AgentProblemStore
import cx.lpm.mobile.core.data.agents.AskWords
import cx.lpm.mobile.core.data.automations.AutomationsStore
import cx.lpm.mobile.core.data.automations.atWork
import cx.lpm.mobile.core.data.automations.stop
import cx.lpm.mobile.core.data.link.LinkState
import cx.lpm.mobile.core.data.link.LinkStatusLine
import cx.lpm.mobile.core.data.link.LinkView
import cx.lpm.mobile.core.data.linkicons.LinkIconStore
import cx.lpm.mobile.core.data.linkicons.SiteIcon
import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.machines.MachineImporter
import cx.lpm.mobile.core.data.machines.MachineSection
import cx.lpm.mobile.core.data.machines.PairedMachineFeeds
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.NotificationPrefs
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.prefs.ProjectNotifyLevel
import cx.lpm.mobile.core.data.prefs.notificationPrefs
import cx.lpm.mobile.core.data.prefs.notificationPrefsFlow
import cx.lpm.mobile.core.data.prefs.setNotificationPrefs
import cx.lpm.mobile.core.data.projects.AgentRepliesStore
import cx.lpm.mobile.core.data.projects.ListFolds
import cx.lpm.mobile.core.data.projects.MergedCopiesStore
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.allowCopyScripts
import cx.lpm.mobile.core.data.projects.archiveAgent
import cx.lpm.mobile.core.data.projects.canArchiveAgents
import cx.lpm.mobile.core.data.projects.canEditAbout
import cx.lpm.mobile.core.data.projects.canFinishPausedAgents
import cx.lpm.mobile.core.data.projects.canPinProjects
import cx.lpm.mobile.core.data.projects.canPromptEachCopy
import cx.lpm.mobile.core.data.projects.canSetCopyPorts
import cx.lpm.mobile.core.data.projects.canSetCopyScripts
import cx.lpm.mobile.core.data.projects.finishPausedAgent
import cx.lpm.mobile.core.data.projects.loadCopyScripts
import cx.lpm.mobile.core.data.projects.markAgentSeen
import cx.lpm.mobile.core.data.projects.markAgentUnread
import cx.lpm.mobile.core.data.projects.saveCopyScripts
import cx.lpm.mobile.core.data.projects.setCopyPorts
import cx.lpm.mobile.core.data.projects.setPinned
import cx.lpm.mobile.core.data.projects.setProjectAbout
import cx.lpm.mobile.core.data.projects.undoAgentArchive
import cx.lpm.mobile.core.data.push.WaitingHeadsUp
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MachineVisit
import cx.lpm.mobile.core.data.session.SessionAlerts
import cx.lpm.mobile.core.data.session.SessionState
import cx.lpm.mobile.core.data.terminals.TerminalsState
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.terminals.agentTabFacts
import cx.lpm.mobile.core.data.tips.TipsStore
import cx.lpm.mobile.core.data.tips.firstOpen
import cx.lpm.mobile.core.model.AboutLink
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.AppTip
import cx.lpm.mobile.core.model.AutomationAtWork
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.ProjectFolder
import cx.lpm.mobile.core.model.WorkStatusInput
import cx.lpm.mobile.feature.projects.duplicate.CopyScriptsActions
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import javax.inject.Inject
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update

/** The projects list on the live Mac (iOS `ProjectsView`). */
@HiltViewModel
class ProjectsViewModel @Inject constructor(
    private val session: MacSession,
    private val clock: Clock,
    private val device: ThisDevice,
    private val feeds: PairedMachineFeeds,
    private val tips: TipsStore,
    private val prefs: AppPreferences
) : ViewModel() {
    private val projects: ProjectsStore = session.store()
    private val terminals: TerminalsStore = session.store()
    private val machines: MachineImporter = session.store()
    private val dialogs: AgentDialogStore = session.store()
    private val icons: LinkIconStore = session.store()
    private val merged: MergedCopiesStore = session.store()
    private val automations: AutomationsStore = session.store()

    /** The seen agents opened, and in Demo Mode, which keeps nothing, the folders too. */
    private val opened = MutableStateFlow<Map<String, Boolean>>(emptyMap())

    val alerts: StateFlow<SessionAlerts.Alerts> = session.alerts.alerts

    val linkIcons: StateFlow<Map<String, SiteIcon>> = icons.icons

    /** How many replies aren't read yet, for the More menu's count. */
    val unreadReplies: StateFlow<Int> = session.store<AgentRepliesStore>().replies
        .map { replies -> replies.count { it.unread } }
        .distinctUntilChanged()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), 0)

    private val link: Flow<Pair<LinkState, LinkView>> =
        combine(session.link.state, session.link.views, ::Pair)

    private val listed: Flow<Pair<ProjectsState, AgentDialogState>> =
        combine(projects.state, dialogs.state, ::Pair)

    private val askDockFolded: Flow<Boolean> = prefs.data
        .map { prefs.bool(PreferenceKeys.PROJECT_ASK_DOCK_FOLDED) == true }
        .distinctUntilChanged()

    /** The tabs, with the stopped agents' problems, which the rows read as they build. */
    private val tabs: Flow<TerminalsState> =
        combine(terminals.state, session.store<AgentProblemStore>().state) { t, _ -> t }

    private val expanded: Flow<Map<String, Boolean>> = combine(
        session.state.map { it.activeMacId }.distinctUntilChanged(),
        prefs.data.map { prefs.string(PreferenceKeys.LIST_FOLDS) }.distinctUntilChanged(),
        opened
    ) { mac, _, here -> ListFolds.of(prefs, mac) + here }

    private val extras: Flow<ListExtras> = combine(
        tabs,
        expanded,
        feeds.shownIds,
        tips.closed,
        combine(
            askDockFolded,
            session.store<WaitingHeadsUp>().onScreen,
            automations.atWork(projects.state),
            prefs.notificationPrefsFlow(),
            ::ListAsides
        )
    ) { t, open, shown, closed, asides -> ListExtras(t, open, shown, closed, asides) }

    val uiState: StateFlow<ProjectsUiState> = combine(
        session.state,
        link,
        listed,
        feeds.listedSections,
        extras
    ) { s, (linkState, view), (p, asks), sections, extras ->
        buildState(s, linkState, view, p, sections, extras, asks)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ProjectsUiState())

    /** The merged copies the list offers to remove. */
    val mergedOffer: StateFlow<MergedOffer?> =
        combine(session.state, projects.state, merged.state) { s, p, m ->
            MergedOffer.of(p.projects, m).takeIf { s.isReady }
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    init {
        // Terminal rows are named after their tabs, and only the Mac knows those
        // names: ask again whenever an agent starts somewhere new.
        projects.state
            .map { s -> s.projects.filter { it.hasAgentStatus }.map { it.name } }
            .distinctUntilChanged()
            .onEach { names -> names.forEach(terminals::loadTerminals) }
            .launchIn(viewModelScope)
    }

    /** What the list reads besides the session, the link and the projects. */
    private data class ListExtras(
        val tabs: TerminalsState,
        val open: Map<String, Boolean>,
        val shownMachines: Set<String>,
        val closedTips: Set<String>,
        val asides: ListAsides
    )

    private data class ListAsides(
        val askDockFolded: Boolean,
        val terminalOnScreen: String?,
        val automations: Map<String, List<AutomationAtWork>>,
        val notify: NotificationPrefs
    )

    private fun buildState(
        s: SessionState,
        link: LinkState,
        view: LinkView,
        p: ProjectsState,
        sections: List<MachineSection>,
        extras: ListExtras,
        asks: AgentDialogState
    ): ProjectsUiState {
        val ready = s.isReady
        val stale = link.listAsOf != null && !ready
        val inputs = RowInputs(
            terminalTitles = extras.tabs.terminalTitles,
            tabs = extras.tabs.terminals,
            tabFacts = terminals.agentTabFacts(extras.tabs),
            problems = problemInputs(session),
            queued = link.queued,
            stale = stale,
            expanded = extras.open,
            now = clock.millis(),
            machines = sections,
            activeMacId = s.activeMacId,
            macName = s.activeRecord?.displayName,
            macNoun = view.noun,
            linkReady = ready,
            archivable = projects.canArchiveAgents,
            finishesPaused = projects.canFinishPausedAgents,
            canPin = projects.canPinProjects,
            dialogs = asks.takeIf { dialogs.available },
            dialogInput = dialogs.inputAvailable,
            dialogForm = dialogs.formAvailable,
            automations = extras.asides.automations,
            notify = extras.asides.notify
        )
        val rows = p.listRows(inputs)
        val waiting = link.waitingCount
        val dragging = link.slowConnect && view.issue?.isConnecting == true
        return ProjectsUiState(
            title = MacTitleState(
                name = s.activeRecord?.displayName ?: "Computer",
                status = view.statusLine,
                detail = when {
                    waiting > 0 && !ready -> MacTitleDetail.Waiting(waiting)

                    view.statusLine.tone == LinkStatusLine.Tone.Problem ||
                        dragging -> MacTitleDetail.Details

                    else -> null
                },
                // Demo Mode is one Mac, whatever that Mac connects to.
                shownCount = if (s.demoMode) 1 else 1 + sections.size
            ),
            macs = s.macs.map { macChoice(it, s, link, view, extras.shownMachines) },
            demoMode = s.demoMode,
            linkReady = ready,
            rows = rows,
            pinned = p.pinnedRows(inputs),
            tip = extras.closedTips.firstOpen(listOf(AppTip.ProjectMenu))
                .takeIf { p.projects.isNotEmpty() },
            listIsEmpty = p.projects.isEmpty() && sections.isEmpty(),
            loaded = p.projectsLoaded,
            issue = view.visibleIssue?.takeUnless { it.isConnecting },
            listAge = link.listAsOf?.takeIf { stale && !view.quietReconnect },
            macNoun = view.noun,
            // A Mac that revoked this device is up; it just won't take anything from it.
            repairFooter = RepairFooter(device.noun, view.macLabel)
                .takeIf { s.needsRepair || link.identityRejected },
            folders = p.groups,
            duplicateDefaults = p.duplicateDefaults,
            canEditAbout = projects.canEditAbout,
            canPromptEachCopy = projects.canPromptEachCopy,
            projects = p.projects,
            canSetCopyPorts = projects.canSetCopyPorts,
            canSetCopyScripts = projects.canSetCopyScripts,
            copyScripts = p.copyScripts,
            duplicateProgress = p.duplicateProgress,
            workStatusMenu = p.workStatusMenu,
            pendingArchive = p.pendingAgentArchive,
            dialogFeedback = asks.feedback,
            asks = rows.flatMap { it.waiting }.filter {
                it.terminal !=
                    extras.asides.terminalOnScreen
            },
            askDockFolded = extras.asides.askDockFolded
        )
    }

    private fun macChoice(
        mac: MacRecord,
        s: SessionState,
        link: LinkState,
        view: LinkView,
        shown: Set<String>
    ): MacChoice {
        val active = mac.localId == s.activeMacId
        return MacChoice(
            id = mac.localId,
            name = mac.displayName,
            active = active,
            shown = active || mac.localId in shown,
            linuxHost = mac.isLinuxHost,
            status = if (active) {
                MacStatus.Live(view.statusLine.text)
            } else {
                MacStatus.Reach(link.reach[mac.localId], mac.lastConnected)
            }
        )
    }

    fun toggleFolder(folder: ProjectFolder, expandedNow: Boolean) =
        setFold(folder.id, open = !expandedNow)

    fun toggleMachine(slug: String, expandedNow: Boolean) = setFold("m:$slug", open = !expandedNow)

    private fun setFold(id: String, open: Boolean) {
        val s = session.state.value
        val mac = s.activeMacId
        if (s.demoMode || mac == null) {
            opened.update { it + (id to open) }
        } else {
            ListFolds.set(prefs, mac, id, open, saved = s.macs.map { it.localId })
        }
    }

    /** Open or fold again the seen agents past the Mac's limit. */
    fun toggleSeenAgents(project: Project) {
        val key = "s:" + project.name
        opened.update { it + (key to (it[key] != true)) }
    }

    fun archiveAgent(project: Project, row: ProjectAgentRow) =
        projects.archiveAgent(row, project.name)

    fun undoArchive() = projects.undoAgentArchive()

    fun markAgentSeen(project: Project, row: ProjectAgentRow) =
        projects.markAgentSeen(row, project.name)

    fun markAgentUnread(project: Project, row: ProjectAgentRow) =
        projects.markAgentUnread(row, project.name)

    fun finishPausedAgent(project: Project, row: ProjectAgentRow) =
        projects.finishPausedAgent(row, project.name)

    val tabActions = AgentTabActions.of(session)

    fun stopAutomation(line: AutomationAtWork) = automations.stop(line)

    /** Ask for a waiting agent's dialog while its row is on screen. */
    suspend fun followDialog(project: String, terminal: String, key: String) =
        dialogs.follow(project, terminal, key)

    fun pickDialog(read: AgentDialogRead, option: AgentDialogOption, adding: AskWords? = null) =
        dialogs.pick(option, read, adding)

    fun writeDialog(
        read: AgentDialogRead,
        option: AgentDialogOption,
        text: String,
        approve: Boolean
    ) = dialogs.write(option, text, approve, read)

    fun formDialog(read: AgentDialogRead, action: AgentFormAction) = dialogs.act(action, read)

    /** Keep the questions docked at the list's ends to one line, or show them whole. */
    fun foldAskDock(folded: Boolean) = prefs.setBool(PreferenceKeys.PROJECT_ASK_DOCK_FOLDED, folded)

    /** Open one of the Mac's machines, or another saved here, in place of the live Mac. */
    fun switchToMachine(slug: String) {
        feeds.section(slug)?.let(machines::switchTo)
    }

    /** Press the step a machine's trouble offers. */
    fun takeStep(slug: String) = feeds.take(slug)

    /**
     * Open a machine's project, or one of its terminals, in a session of its own while
     * this Mac stays connected; null when it can't be opened from here.
     */
    fun visit(slug: String, project: String, terminal: String? = null): MachineVisit? {
        val section = feeds.section(slug)?.takeIf { it.canOpen } ?: return null
        return session.beginVisit(section.machine, section.record, project, terminal)
    }

    suspend fun refresh() = projects.refresh()

    fun refreshReach() = session.link.refreshReach()

    fun leaveVisit() = session.leaveVisit()

    fun start(project: Project, profile: String) = projects.startProject(project, profile)

    fun duplicate(project: Project, options: DuplicateOptions) =
        projects.duplicateProject(project, options)

    fun setAbout(project: Project, about: String) = projects.setProjectAbout(project, about)

    fun setCopyPorts(project: Project, on: Boolean) = projects.setCopyPorts(project, on)

    val copyScriptsActions = CopyScriptsActions(
        projects::loadCopyScripts,
        projects::saveCopyScripts,
        projects::allowCopyScripts
    )

    fun requestLinkIcon(link: AboutLink) = icons.request(link)

    fun askMergedCopies() = merged.ask()

    fun dismissMerged(copies: List<Project>) = merged.dismiss(copies)

    fun moveToFolder(project: Project, folder: ProjectFolder?) =
        projects.moveProject(project, folder)

    fun moveToNamedFolder(project: Project, name: String) =
        projects.moveProjectToNamed(project, name)

    fun setPinned(project: Project, pinned: Boolean) = projects.setPinned(project, pinned)

    fun setNotifyLevel(project: Project, level: ProjectNotifyLevel) =
        prefs.setNotificationPrefs(prefs.notificationPrefs.withLevel(project.name, level))

    fun closeTip(tip: AppTip) = tips.close(tip)

    fun createFolder(name: String) = projects.createFolder(name)

    fun renameFolder(folder: ProjectFolder, name: String) = projects.renameFolder(folder, name)

    fun deleteFolder(folder: ProjectFolder) = projects.deleteFolder(folder)

    fun setWorkStatus(project: String, input: WorkStatusInput?) =
        projects.setWorkStatus(project, input)

    fun cancelQueued(id: String) = session.link.cancelQueued(id)

    fun retryQueued(id: String) = session.link.retryQueued(id)

    fun exitDemo() = session.exitDemo()

    fun toggleShown(macId: String) = feeds.toggle(macId)

    fun listAppeared(appeared: Boolean) = feeds.listAppeared(appeared)

    fun addMachine() = session.beginAddMac()

    fun manageMachines() = session.link.update { it.copy(manageOpen = true) }

    fun showConnectionDetails() = session.link.update { it.copy(sheetOpen = true) }

    fun dismissError() = session.alerts.dismissError()

    fun dismissNotice() = session.alerts.dismissNotice()
}
