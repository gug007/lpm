package cx.lpm.mobile.feature.terminal

import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentModeChoice
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ChatAgentChoices
import cx.lpm.mobile.core.model.LastOutputChoice
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.TerminalOutputChoices
import cx.lpm.mobile.core.model.TerminalViewChoice
import cx.lpm.mobile.core.model.TerminalViewMode
import cx.lpm.mobile.core.navigation.CommandEditorKey
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.navigation.ManageCommandsKey
import cx.lpm.mobile.core.navigation.Navigator
import cx.lpm.mobile.core.navigation.ProjectKey
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.core.ui.ForkIntoCopyDialog
import cx.lpm.mobile.core.web.FindStep
import cx.lpm.mobile.core.web.TerminalWebController
import cx.lpm.mobile.core.web.TypingTurn
import cx.lpm.mobile.core.web.rememberTerminalWebController
import cx.lpm.mobile.feature.terminal.composer.ComposerRoute
import cx.lpm.mobile.feature.terminal.composer.ComposerTarget
import cx.lpm.mobile.feature.terminal.conversation.ConversationModeUiState
import cx.lpm.mobile.feature.terminal.conversation.ConversationRoute
import cx.lpm.mobile.feature.terminal.conversation.ConversationTarget
import cx.lpm.mobile.feature.terminal.conversation.ConversationTheme
import cx.lpm.mobile.feature.terminal.conversation.LocalOpenFileAt
import cx.lpm.mobile.feature.terminal.conversation.chatModelChoice
import cx.lpm.mobile.feature.terminal.conversation.conversationLimitOffered
import cx.lpm.mobile.feature.terminal.conversation.conversationModeViewModel
import cx.lpm.mobile.feature.terminal.conversation.conversationProjectPath
import cx.lpm.mobile.feature.terminal.conversation.rememberCopy
import cx.lpm.mobile.feature.terminal.undo.UndoTurnHost
import cx.lpm.mobile.feature.terminal.undo.undoTurnViewModel
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * A terminal named by its ids. Until the project's terminal list holds it, it's
 * opening — or unavailable once the list shows it's gone (a notification or an
 * agent row can name a terminal before its list has loaded). One that has shown
 * stays on screen with how it ended, and carries on as the tab lpm reopened in its
 * place after a restart.
 */
@Composable
internal fun TerminalRoute(
    key: TerminalKey,
    navigator: Navigator,
    slots: TerminalSlots,
    modifier: Modifier = Modifier,
    viewModel: TerminalViewModel = hiltViewModel<TerminalViewModel, TerminalViewModel.Factory>(
        creationCallback = { it.create(key) }
    )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val stopping by viewModel.stopping.collectAsStateWithLifecycle()
    val agentWorking = state.agent?.state == AgentState.Working
    LaunchedEffect(agentWorking) { if (!agentWorking) viewModel.agentStopped() }
    val terminal = state.terminal
    val project = state.project
    // Asked again after a Mac switch or a reconnect, which clear the list this waits on.
    val listed = terminal != null && state.listLoaded
    LaunchedEffect(state.activeMacId, state.connectionReady, listed) {
        if (!listed) viewModel.loadTerminals()
    }
    if (terminal == null || project == null) {
        TerminalPlaceholder(
            loading = !state.listLoaded,
            onBack = navigator::back,
            modifier = modifier
        )
        return
    }
    var backgrounded by remember { mutableStateOf(false) }
    DisposableEffect(viewModel) {
        viewModel.appear()
        onDispose { viewModel.disappear() }
    }
    LifecycleStartEffect(viewModel) {
        if (backgrounded) viewModel.resume()
        onStopOrDispose { backgrounded = true }
    }
    // A tab lpm reopened in this one's place gets a fresh web view and composer.
    androidx.compose.runtime.key(terminal.id) {
        val controller = rememberTerminalWebController()
        var findOpen by remember { mutableStateOf(false) }
        var findQuery by remember { mutableStateOf("") }
        var pickingTurn by remember { mutableStateOf(false) }
        val undoTarget = ConversationTarget(terminal.id, terminal.project, key.session)
        val undoModel = undoTurnViewModel(undoTarget)
        val modeModel = conversationModeViewModel(undoTarget)
        val modeState by modeModel.uiState.collectAsStateWithLifecycle()
        val mode = modeState.takeIf { state.showsConversation && state.keptAnswer == null }
            ?: ConversationModeUiState()
        val scope = rememberCoroutineScope()
        val haptics = LocalHapticFeedback.current
        val model = chatModelChoice(
            target = undoTarget,
            shown = state.showsConversation && state.keptAnswer == null,
            ready = state.connectionReady,
            agent = state.agent?.state,
            onPick = { haptics.performHapticFeedback(HapticFeedbackType.ContextClick) }
        )
        val openSpawned = { spawned: TerminalInfo ->
            viewModel.claimSpawned(spawned)
            navigator.navigate(TerminalKey(spawned.project, spawned.id, key.session))
        }
        DisposableEffect(controller) {
            controller.turn =
                TypingTurn({ viewModel.mayType(controller) }, { viewModel.typed(controller) })
            viewModel.openScreen(controller, controller.hooks(scope, viewModel))
            onDispose {
                if (controller.submitting) viewModel.leaveScreen(controller)
                controller.leave { viewModel.closeScreen(controller) }
            }
        }
        DisposableEffect(terminal.id) {
            viewModel.onScreen(terminal.id, shown = true)
            onDispose { viewModel.onScreen(terminal.id, shown = false) }
        }
        if (!state.showsConversation) LaunchedEffect(viewModel) { viewModel.followAsk() }
        val openPaths = { paths: List<String>, line: Int ->
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            navigator.navigate(
                FilePreviewKey(
                    key.project,
                    paths,
                    line,
                    key.session,
                    promptTerminal = terminal.id.takeIf { state.showsComposer }
                )
            )
        }
        val copy = rememberCopy()
        val copyLastOutput = {
            scope.launch {
                controller.lastOutput().takeIf { it.isNotEmpty() }?.let {
                    copy(it)
                    haptics.performHapticFeedback(HapticFeedbackType.Confirm)
                }
            }
            Unit
        }
        // Terminal and Chat, in the "…" menu and on the composer's key bar.
        val views = TerminalViewChoice(
            mode = state.viewMode,
            view = state.conversationView,
            onPickView = viewModel::setConversationView,
            onPick = viewModel::setViewMode
        )
            .takeIf { state.offersView }
        LpmTheme(darkTheme = true) {
            val light = state.lightAround()
            SystemBarIcons(light)
            TerminalScreen(
                state = state,
                terminal = terminal,
                controller = controller,
                stream = TerminalStreamCallbacks(
                    onInput = { viewModel.input(it, terminal.id) },
                    onEnter = { viewModel.pressEnter(it, terminal.id) },
                    onResize = viewModel::resize,
                    onRevive = viewModel::resync,
                    onPageRestart = viewModel::reseed,
                    onFirstContent = viewModel::contentShown,
                    // A chat sets no width, so the screen under it isn't worth keeping.
                    onScreen = viewModel::keepScreen.takeIf {
                        state.keepsScreen && !state.showsConversation
                    },
                    onOpenPath = openPaths,
                    onAddToPrompt = if (state.showsComposer) {
                        { text ->
                            viewModel.addToPrompt(text)
                            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                        }
                    } else {
                        null
                    },
                    onFind = { text ->
                        findQuery = text
                        findOpen = true
                        controller.find(text, FindStep.Type)
                    }
                ),
                onBack = navigator::back,
                onTakeControl = viewModel::claimControl,
                onRestart = viewModel::restart,
                onCloseTab = {
                    viewModel.closeTab()
                    navigator.back()
                },
                agentGroups = viewModel::switchGroups,
                // Over its project, as its notification opens it.
                onSwitchAgent = { agent ->
                    navigator.reset(
                        ProjectKey(agent.project),
                        TerminalKey(agent.project, agent.terminalId)
                    )
                },
                modifier = modifier,
                trailing = {
                    val onFind = { findOpen = true }
                    val onUndoTurns = { pickingTurn = true }
                    slots.projectMenu(
                        this,
                        project,
                        terminal,
                        key.session,
                        views,
                        ChatAgentChoices(
                            mode.mode?.let { now ->
                                AgentModeChoice(now, mode.switching, state.connectionReady) {
                                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                                    modeModel.pick(it)
                                }
                            },
                            model
                        ),
                        TerminalOutputChoices(
                            onFind.takeIf { state.showsComposer && !state.showsConversation },
                            controller.lastCommand
                                .takeIf { it.isNotEmpty() && !state.showsConversation }
                                ?.let { LastOutputChoice(it, copyLastOutput) }
                        ),
                        onUndoTurns.takeIf {
                            undoModel.canUndoTurn() && terminal.cli.isNotEmpty() &&
                                !state.showsConversation
                        },
                        openSpawned
                    )
                },
                undoTurn = {
                    UndoTurnHost(
                        target = undoTarget,
                        picking = pickingTurn,
                        onClosePicker = { pickingTurn = false },
                        onTell = viewModel::compose,
                        viewModel = undoModel
                    )
                },
                connectionBanner = { slots.connectionBanner(key.session, state.kept?.lastSeen) },
                findBar = {
                    if (findOpen) {
                        TerminalFindBar(
                            query = findQuery,
                            onQueryChange = { findQuery = it },
                            controller = controller,
                            onDone = {
                                findOpen = false
                                findQuery = ""
                                controller.clearFind()
                            }
                        )
                    }
                },
                limitBar = {
                    val shown = state.shownLimitStop
                    // A conversation's error card offers the move itself.
                    val carded = if (shown?.kind == "limit" && state.showsConversation) {
                        conversationLimitOffered(
                            ConversationTarget(terminal.id, terminal.project, key.session)
                        )
                    } else {
                        false
                    }
                    shown?.takeUnless { carded }?.let { stop ->
                        TerminalLimitStopBar(
                            stop = stop,
                            canContinue = state.canSwitchAccount,
                            onContinue = { offer ->
                                if (viewModel.continueAfterLimit(offer)) {
                                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                                }
                            },
                            onDismiss = {
                                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                                viewModel.dismissLimitStop()
                            },
                            otherAccounts = slots.tabAccountChoices?.let { choices ->
                                { choices(this, key.session, terminal) }
                            },
                            agents = state.continueAgents,
                            onContinueIn = { agent ->
                                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                                viewModel.continueInAgent(agent, openSpawned)
                            },
                            onSwitchModel = {
                                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                                viewModel.continueWithModel()
                            },
                            onContinueAtReset = { all ->
                                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                                viewModel.continueAtReset(all)
                            },
                            onCancelContinue = { continues ->
                                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                                viewModel.cancelContinue(continues)
                            },
                            awakeNote = { continues, now ->
                                val awake = limitAwakeViewModel(key.session)
                                val awakeState by awake.state.collectAsStateWithLifecycle()
                                LimitAwakeNote(awakeState, continues, now) {
                                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                                    awake.hold(continues)
                                }
                            }
                        )
                    }
                },
                conversation = {
                    val git by rememberUpdatedState(state.git)
                    var forkingIntoCopy by remember { mutableStateOf<String?>(null) }
                    ConversationTheme(state.conversationView) {
                        CompositionLocalProvider(
                            LocalOpenFileAt provides { path, line -> openPaths(listOf(path), line) }
                        ) {
                            ConversationRoute(
                                target = ConversationTarget(
                                    terminal.id,
                                    terminal.project,
                                    key.session
                                ),
                                background = state.look.theme.backgroundColor,
                                onOpenPath = { path -> openPaths(listOf(path), 0) },
                                onCompose = viewModel::compose,
                                onEditPrompt = viewModel::editPrompt,
                                onPutBack = viewModel::putBackPrompt,
                                onFocusComposer = viewModel::focusComposer,
                                onSend = viewModel::submit,
                                onCloseAndSend = viewModel::closePanelAndSubmit,
                                rewindable = terminal.cli == "claude",
                                slots = slots,
                                onReview = { path ->
                                    navigator.navigate(
                                        GitReviewKey(
                                            key.project,
                                            key.session,
                                            focus = path,
                                            terminal = terminal.id
                                        )
                                    )
                                },
                                projectPath = { path -> conversationProjectPath(path, git) },
                                onShowTerminal = {
                                    viewModel.setViewMode(TerminalViewMode.Terminal)
                                },
                                onFork = if (state.canFork && terminal.cli == "claude") {
                                    { at -> viewModel.fork(at, openSpawned) }
                                } else {
                                    null
                                },
                                onForkCopy = if (state.canForkCopy && terminal.cli == "claude") {
                                    { at -> forkingIntoCopy = at }
                                } else {
                                    null
                                },
                                onAskAside = if (state.canFork) {
                                    { at, words -> viewModel.askAside(at, words, openSpawned) }
                                } else {
                                    null
                                },
                                onRunCommand = if (state.canTypeInNewTerminal) {
                                    { command -> viewModel.typeInNewTerminal(command, openSpawned) }
                                } else {
                                    null
                                },
                                onOpenTerminal = openSpawned
                            )
                        }
                    }
                    forkingIntoCopy?.let { at ->
                        ForkIntoCopyDialog(
                            title = terminal.title,
                            onFork = { viewModel.forkIntoCopy(at) },
                            onDismiss = { forkingIntoCopy = null }
                        )
                    }
                },
                composer = {
                    ComposerRoute(
                        target = ComposerTarget(
                            terminal.id,
                            terminal.project,
                            terminal.label,
                            key.session
                        ),
                        project = project,
                        background = if (light) Color.White else state.look.theme.backgroundColor,
                        slots = slots,
                        onHideTerminalKeyboard = controller::hideKeyboard,
                        onStop = if (agentWorking) {
                            viewModel::stopAgent
                        } else {
                            null
                        },
                        stopping = terminal.id in stopping,
                        view = views,
                        // Return in an asking agent's menu picks whichever option is
                        // highlighted, so its question's card answers it.
                        replies = state.agent?.state != AgentState.NeedsYou,
                        onManageCommands = {
                            navigator.navigate(ManageCommandsKey(key.project, key.session))
                        },
                        onSaveAsCommand = { text ->
                            navigator.navigate(
                                CommandEditorKey(key.project, body = text, session = key.session)
                            )
                        },
                        onPreviewFile = { path ->
                            navigator.navigate(
                                FilePreviewKey(key.project, listOf(path), session = key.session)
                            )
                        }
                    )
                }
            )
        }
    }
}

/** What the store streams the terminal through: this screen's web view. */
private fun TerminalWebController.hooks(scope: CoroutineScope, viewModel: TerminalViewModel) =
    TerminalHooks(
        seed = { cols, rows, data, reset -> seed(data, reset, cols, rows) },
        output = ::feed,
        submit = { text ->
            submit(
                text,
                viewModel.agentCli(),
                covered = viewModel.showsConversation(),
                ended = viewModel.agentEnded()
            ) { held -> viewModel.promptHeld(text, held) }
        },
        capture = { lines, done -> scope.launch { done(capture(lines)) } },
        submitting = { submitting },
        resume = ::sendUnsent,
        size = ::sized
    )

/**
 * Every terminal theme is dark, so the status and navigation bars get light icons while
 * one shows, and dark ones over a [light] conversation.
 */
@Composable
private fun SystemBarIcons(light: Boolean) {
    val window = LocalActivity.current?.window ?: return
    val view = LocalView.current
    DisposableEffect(window, view, light) {
        val bars = WindowCompat.getInsetsController(window, view)
        val status = bars.isAppearanceLightStatusBars
        val navigation = bars.isAppearanceLightNavigationBars
        bars.isAppearanceLightStatusBars = light
        bars.isAppearanceLightNavigationBars = light
        onDispose {
            bars.isAppearanceLightStatusBars = status
            bars.isAppearanceLightNavigationBars = navigation
        }
    }
}
