package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.navigation.AddProjectKey
import cx.lpm.mobile.core.navigation.AutomationKey
import cx.lpm.mobile.core.navigation.MessagesKey
import cx.lpm.mobile.core.navigation.ProjectKey
import cx.lpm.mobile.core.navigation.SettingsKey
import cx.lpm.mobile.core.navigation.StatsKey
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.core.navigation.UsageKey
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.feature.projects.ProjectsSlots
import cx.lpm.mobile.feature.projects.about.ProvideLinkIcons
import cx.lpm.mobile.feature.projects.talk.TalkButton
import cx.lpm.mobile.feature.projects.talk.TalkSheetHost
import cx.lpm.mobile.feature.projects.talk.TalkViewModel
import cx.lpm.mobile.feature.projects.ui.SessionAlertsHost
import cx.lpm.mobile.feature.projects.visit.destination
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** The projects list root, wired to its ViewModel, navigation and dialogs. */
@Composable
fun ProjectsRoute(
    onNavigate: (NavKey) -> Unit,
    modifier: Modifier = Modifier,
    slots: ProjectsSlots = ProjectsSlots(),
    viewModel: ProjectsViewModel = hiltViewModel(),
    talkViewModel: TalkViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val talk = talkViewModel.uiState.collectAsStateWithLifecycle()
    val talkOffered by remember(talk) { derivedStateOf { talk.value.offered } }
    val alerts by viewModel.alerts.collectAsStateWithLifecycle()
    val mergedOffer by viewModel.mergedOffer.collectAsStateWithLifecycle()
    val unreadReplies by viewModel.unreadReplies.collectAsStateWithLifecycle()
    var dialog by remember { mutableStateOf<ProjectsDialog?>(null) }
    var refreshing by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    fun tap() = haptics.performHapticFeedback(HapticFeedbackType.ContextClick)

    // Whatever was opened on another machine is off screen once the list is back.
    LaunchedEffect(Unit) { viewModel.leaveVisit() }
    // The other machines' links stay up while a list is on screen.
    DisposableEffect(viewModel) {
        viewModel.listAppeared(true)
        onDispose { viewModel.listAppeared(false) }
    }
    // With several machines saved, keep the switcher's "is it there?" fresh.
    val manyMacs = state.macs.size > 1
    LaunchedEffect(manyMacs) {
        while (manyMacs) {
            viewModel.refreshReach()
            delay(REACH_REFRESH_MS)
        }
    }
    MergedCopiesWatch(ready = state.linkReady, ask = viewModel::askMergedCopies)
    HapticEffect(state.dialogFeedback)

    ProvideLinkIcons(viewModel.linkIcons, viewModel::requestLinkIcon) {
        ProjectsScreen(
            state = state,
            refreshing = refreshing,
            onRefresh = {
                scope.launch {
                    refreshing = true
                    viewModel.refresh()
                    refreshing = false
                }
            },
            onExitDemo = viewModel::exitDemo,
            modifier = modifier,
            menuActions = ProjectsMenuActions(
                messages = { onNavigate(MessagesKey()) },
                stats = { onNavigate(StatsKey()) },
                usage = { onNavigate(UsageKey()) },
                settings = { onNavigate(SettingsKey) },
                addProject = { onNavigate(AddProjectKey) },
                newFolder = { dialog = ProjectsDialog.NewFolder },
                updateItem = slots.macUpdateMenuItem,
                pairDirectlyItems = slots.pairDirectlyMenuItems
            ),
            macActions = MacSwitcherActions(
                exitDemo = viewModel::exitDemo,
                toggleShown = viewModel::toggleShown,
                addMachine = viewModel::addMachine,
                manageMachines = viewModel::manageMachines,
                showDetails = viewModel::showConnectionDetails,
                pendingMachines = slots.pendingMachines,
                keepAwake = slots.keepAwakeMenu,
                keepAwakeIndicator = slots.keepAwakeIndicator,
                power = slots.powerMenu,
                powerIndicator = slots.powerIndicator,
                signInStop = slots.signInStopMenu,
                signInStopConfirm = slots.signInStopConfirm
            ),
            rowActions = ProjectRowActions(
                open = { onNavigate(ProjectKey(it.name)) },
                start = viewModel::start,
                pickStatus = { project, choice ->
                    if (choice != null && choice.asksNote) {
                        dialog = ProjectsDialog.WorkStatusNote(project, choice)
                    } else {
                        viewModel.setWorkStatus(project.name, choice?.input)
                    }
                },
                move = viewModel::moveToFolder,
                newFolderFor = { dialog = ProjectsDialog.NewFolderFor(it) },
                duplicate = { dialog = ProjectsDialog.Duplicate(it) },
                editAbout = if (state.canEditAbout) {
                    { dialog = ProjectsDialog.About(it, editing = true) }
                } else {
                    null
                },
                openLinks = { dialog = ProjectsDialog.About(it, editing = false) },
                remove = { dialog = ProjectsDialog.RemoveDuplicate(it) },
                openTerminal = { project, id -> onNavigate(TerminalKey(project.name, id)) },
                toggleSeenAgents = viewModel::toggleSeenAgents,
                setPinned = { project, pinned ->
                    tap()
                    viewModel.setPinned(project, pinned)
                },
                setNotifyLevel = viewModel::setNotifyLevel,
                archiveAgent = { project, row ->
                    tap()
                    viewModel.archiveAgent(project, row)
                },
                markAgentSeen = { project, row ->
                    tap()
                    viewModel.markAgentSeen(project, row)
                },
                markAgentUnread = { project, row ->
                    tap()
                    viewModel.markAgentUnread(project, row)
                },
                finishPausedAgent = { project, row ->
                    tap()
                    viewModel.finishPausedAgent(project, row)
                },
                cancelQueued = viewModel::cancelQueued,
                retryQueued = viewModel::retryQueued,
                followDialog = { project, terminal, key ->
                    viewModel.followDialog(project.name, terminal, key)
                },
                pickDialog = viewModel::pickDialog,
                writeDialog = viewModel::writeDialog,
                formDialog = viewModel::formDialog,
                renameTab = { dialog = ProjectsDialog.RenameTab(it) },
                tabs = viewModel.tabActions,
                openAutomation = { onNavigate(AutomationKey(it.project, it.jobId)) },
                stopAutomation = {
                    tap()
                    viewModel.stopAutomation(it)
                }
            ),
            folderActions = FolderActions(
                toggle = viewModel::toggleFolder,
                rename = { dialog = ProjectsDialog.RenameFolder(it) },
                delete = { dialog = ProjectsDialog.DeleteFolder(it) }
            ),
            machineActions = MachineActions(
                toggle = viewModel::toggleMachine,
                switchTo = viewModel::switchToMachine,
                open = { slug, project ->
                    viewModel.visit(slug, project)?.let { onNavigate(it.destination) }
                },
                openTerminal = { slug, project, terminal ->
                    viewModel.visit(slug, project, terminal)?.let { onNavigate(it.destination) }
                },
                step = { slug ->
                    tap()
                    viewModel.takeStep(slug)
                }
            ),
            onFoldAskDock = viewModel::foldAskDock,
            onUndoArchive = {
                tap()
                viewModel.undoArchive()
            },
            onCloseTip = viewModel::closeTip,
            mergedCopies = mergedOffer?.let { offer ->
                {
                    MergedOfferCard(
                        offer = offer,
                        onRemove = { dialog = ProjectsDialog.RemoveMerged(offer.copies) },
                        onNotNow = { viewModel.dismissMerged(offer.copies) }
                    )
                }
            },
            talkButton = if (talkOffered) {
                {
                    TalkButton(
                        onClick = {
                            tap()
                            talkViewModel.begin()
                        }
                    )
                }
            } else {
                null
            },
            slots = slots,
            unreadReplies = unreadReplies
        )
        TalkSheetHost(reading = slots.messageReading)

        ProjectsDialogHost(
            dialog = dialog,
            duplicateDefaults = state.duplicateDefaults,
            actions = ProjectsDialogActions(
                createFolder = viewModel::createFolder,
                moveToFolder = viewModel::moveToNamedFolder,
                renameFolder = viewModel::renameFolder,
                deleteFolder = viewModel::deleteFolder,
                duplicate = viewModel::duplicate,
                setWorkStatus = viewModel::setWorkStatus,
                setAbout = if (state.canEditAbout) viewModel::setAbout else null,
                setCopyPorts = if (state.canSetCopyPorts) viewModel::setCopyPorts else null,
                copyScripts = viewModel.copyScriptsActions.takeIf { state.canSetCopyScripts },
                renameTab = viewModel.tabActions.rename
            ),
            projects = state.projects,
            copyScripts = state.copyScripts,
            canPromptEachCopy = state.canPromptEachCopy,
            reviewChanges = slots.reviewChanges,
            onDismiss = { dialog = null }
        )
        SessionAlertsHost(
            alerts = alerts,
            onDismissError = viewModel::dismissError,
            onDismissNotice = viewModel::dismissNotice
        )
    }
}

private const val REACH_REFRESH_MS = 60_000L
