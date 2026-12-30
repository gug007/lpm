package cx.lpm.mobile.feature.terminal.conversation

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.ConversationPace
import cx.lpm.mobile.core.model.OpenAgent
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.WorkingActivity
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.TerminalSlots
import cx.lpm.mobile.feature.terminal.undo.undoTurnViewModel
import kotlinx.coroutines.delay

/**
 * The conversation over an agent's terminal; [onShowTerminal] for what only it can
 * answer, [onCompose] to put text in the tab's composer, [onFork] and [onForkCopy] to
 * continue the session elsewhere. [background] is the terminal's, behind a dark
 * conversation. [slots] read a reply aloud, with the reader's mini player at the
 * conversation's foot.
 */
@Composable
internal fun ConversationRoute(
    target: ConversationTarget,
    background: Color,
    onOpenPath: (String) -> Unit,
    onCompose: (String) -> Unit,
    onShowTerminal: () -> Unit,
    modifier: Modifier = Modifier,
    /** Puts a prompt back in the composer to send again, by its words, entry and picture count. */
    onEditPrompt: (
        text: String,
        item: String,
        images: Int
    ) -> Unit = { text, _, _ -> onCompose(text) },
    /** Puts a prompt Claude went back to before in the composer, by the same. */
    onPutBack: (
        text: String,
        item: String,
        images: Int
    ) -> Unit = { text, _, _ -> onCompose(text) },
    onFocusComposer: () -> Unit = {},
    onSend: (String) -> Boolean = { false },
    /** Closes what the agent has open in its terminal first. */
    onCloseAndSend: (String) -> Boolean = { false },
    onReview: (String?) -> Unit = {},
    projectPath: (String) -> String? = { null },
    onFork: ((String) -> Unit)? = null,
    onForkCopy: ((String) -> Unit)? = null,
    /** Asks about words of an entry, by its id, in a fork; null for an agent that can't fork. */
    onAskAside: ((at: String, words: String) -> Unit)? = null,
    /** Opens a new terminal with a shell block's commands typed; null where the Mac can't. */
    onRunCommand: ((String) -> Unit)? = null,
    /** Puts another of the project's tabs on screen; null where it can't. */
    onOpenTerminal: ((TerminalInfo) -> Unit)? = null,
    /** The tab runs Claude Code, which can go back to before a prompt. */
    rewindable: Boolean = false,
    slots: TerminalSlots = TerminalSlots(),
    viewModel: ConversationViewModel =
        hiltViewModel<ConversationViewModel, ConversationViewModel.Factory>(
            key = "conversation:${target.session}:${target.terminal}",
            creationCallback = { it.create(target) }
        ),
    footerModel: ReplyFooterViewModel = hiltViewModel(),
    pinsModel: ConversationPinsViewModel =
        hiltViewModel<ConversationPinsViewModel, ConversationPinsViewModel.Factory>(
            key = "conversation-pins:${target.session}:${target.terminal}",
            creationCallback = { it.create(target) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    LifecycleStartEffect(viewModel) {
        viewModel.watch()
        onStopOrDispose { viewModel.unwatch() }
    }
    val activity = LocalActivity.current
    DisposableEffect(viewModel) {
        viewModel.show()
        onDispose { if (activity?.isChangingConfigurations != true) viewModel.hide() }
    }
    // The status once it's held a moment, which the rows take even with no entries
    // after it (`ConversationPace`).
    val live = state.live
    LaunchedEffect(viewModel, live) {
        viewModel.settle(null)
        delay(ConversationPace.WAIT_MS)
        viewModel.settle(live)
    }
    val meterModel = rememberConversationMeter(target)
    val meterState by meterModel.state.collectAsStateWithLifecycle()
    LaunchedEffect(meterModel) { meterModel.loadOptions() }
    val (provider, agentOptions) = meterState.provider to meterState.options
    val limitModel = conversationLimitViewModel(target)
    val footer = footerModel.footer.collectAsStateWithLifecycle()
    val limitState by limitModel.state.collectAsStateWithLifecycle()
    val limitMove by rememberUpdatedState(limitState.move)
    val limitStop by rememberUpdatedState(limitState.stop)
    val waiting = state.agent?.takeIf { it.state == AgentState.NeedsYou }
    if (waiting != null) {
        LaunchedEffect(waiting.id, waiting.since) { viewModel.followDialog(waiting.id) }
    }
    if (state.readsStart && state.connected) {
        LaunchedEffect(viewModel) { viewModel.followStart() }
    }
    // Read when a row asks, so a call's detail or an image arriving redraws the rows
    // that show it and not every row.
    val details by rememberUpdatedState(state.details)
    val held by rememberUpdatedState(state.held)
    val images by rememberUpdatedState(state.images)
    val heldUp by rememberUpdatedState(state.heldUp)
    val pictures = viewModel.media.pictures.collectAsStateWithLifecycle()
    val ask by rememberUpdatedState(state.ask ?: state.start)
    val (links, showsImages) = state.links to state.showsImages
    val undoModel = undoTurnViewModel(target)
    val undoChecking = undoModel.checking.collectAsStateWithLifecycle()
    val canUndo = undoModel.canUndoTurn()
    val canUndoFile = canUndo && undoModel.canUndoFile()
    val rewind = rememberConversationRewind(viewModel, undoModel::withLpmFiles, onPutBack)
    val items by rememberUpdatedState(state.items)
    val rows by rememberUpdatedState(state.rows)
    val quoteWords = remember { ConversationQuoteWords() }
    // A reply a quote is from, to bring into view.
    var reveal by remember { mutableStateOf<ConversationReveal?>(null) }
    val canRewind = rewindable && !state.paced && viewModel.canRewind()
    val takingBack = viewModel.takingBack.collectAsStateWithLifecycle()
    val askedStep by viewModel.asked.collectAsStateWithLifecycle()
    val canTakeBack = rewindable && viewModel.canTakeBack()
    val agentsShown by viewModel.agentsShown.collectAsStateWithLifecycle()
    val askedCommand by viewModel.askedCommand.collectAsStateWithLifecycle()
    val showsAgents = provider != "codex" && viewModel.showsAgents
    val tray = remember(state.items, live, showsAgents) {
        if (showsAgents) ConversationAgentsTray.agents(state.items, live) else emptyList()
    }
    val listed = remember(tray) { tray.mapTo(HashSet()) { it.id } }
    val opened = remember(agentsShown.open, showsAgents, tray, state.items, live) {
        agentsShown.open?.takeIf { showsAgents }?.let { id ->
            tray.firstOrNull { it.id == id } ?: ConversationAgentsTray.find(state.items, id, live)
        }
    }
    // The composer reads the agent open from the store: its name and whether a
    // message can still reach it. One whose call is gone closes.
    LaunchedEffect(opened?.let(::OpenAgent)) {
        if (agentsShown.open != null) viewModel.openAgent(opened?.let(::OpenAgent))
    }
    val isLive by rememberUpdatedState(live)
    val openAgent = remember(viewModel) {
        { id: String? ->
            val agent = id?.let { ConversationAgentsTray.find(items, it, isLive) }
            if (agent?.tool?.agent?.hasChat != false) viewModel.openAgent(agent?.let(::OpenAgent))
        }
    }
    BackHandler(enabled = opened != null) { openAgent(null) }
    val agent = providerMeta(provider).short
    val place = state.projectLabel.ifEmpty { target.project }
    val reading = remember(slots, target, agent, place) {
        slots.messageReading?.let { read ->
            @Composable { row: String, markdown: String ->
                read("${target.terminal}:$row", agent, place, markdown, target.session)
            }
        }
    }
    val onTodo = rememberKeepAsTodo(viewModel)
    val actions = remember(
        viewModel,
        agent,
        canRewind,
        canUndo,
        canUndoFile,
        canTakeBack,
        links,
        showsImages,
        onOpenPath,
        onCompose,
        onEditPrompt,
        onFocusComposer,
        onSend,
        onCloseAndSend,
        onReview,
        projectPath,
        onShowTerminal,
        onFork,
        onForkCopy,
        onAskAside,
        onTodo,
        onRunCommand,
        onOpenTerminal,
        reading,
        showsAgents,
        provider,
        agentOptions,
        limitModel,
        footerModel,
        slots
    ) {
        ConversationActions(
            onLoadEarlier = viewModel::loadEarlier,
            onLoadDetail = viewModel::loadDetail,
            detail = { viewModel.detail(details, held, it) },
            onLoadWhole = viewModel::loadWhole,
            onCommandUnread = undoModel::commandUnread,
            onOpenPath = onOpenPath,
            onReview = onReview,
            projectPath = projectPath,
            onCompose = onCompose,
            onEditPrompt = onEditPrompt,
            onFocusComposer = onFocusComposer,
            onShowTerminal = onShowTerminal,
            onDontContinue = viewModel::dontContinue,
            onSend = onSend,
            onCloseAndSend = onCloseAndSend,
            agent = agent,
            onRewind = if (canRewind) {
                { item -> rewind.ask(items, item) }
            } else {
                null
            },
            cut = { item ->
                CutPrompt.of(
                    item,
                    whole = { viewModel.wholePrompt(held, item) },
                    read = { viewModel.readWholePrompt(item) },
                    onUnread = undoModel::promptUnread
                )
            },
            onUndoTurn = if (canUndo) undoModel::undo else null,
            undoChecking = { undoChecking.value },
            onUndoFile = if (canUndoFile) undoModel::undoFile else null,
            onFork = onFork,
            onForkCopy = onForkCopy,
            onAskAside = onAskAside,
            onTodo = onTodo,
            onRunCommand = onRunCommand,
            onPick = { option, adding -> ask?.let { viewModel.pick(it, option, adding) } },
            onAnswerInComposer = { option ->
                ask?.let { viewModel.answerInComposer(it, option) } == true
            },
            onForm = { action -> ask?.let { viewModel.act(it, action) } },
            onMcpForm = { action, first -> ask?.let { viewModel.act(it, action, first) } },
            onWrite = { option, text, approve ->
                ask?.let { viewModel.write(it, option, text, approve) }
            },
            links = links,
            showsImages = showsImages,
            image = { item, index -> viewModel.image(images, item, index) },
            onLoadImage = viewModel::loadImage,
            picture = { file -> pictures.value[file] },
            onLoadPicture = viewModel.media::load,
            reading = reading,
            provider = provider,
            agentOptions = agentOptions,
            replyFooter = { footer.value },
            onReplyFooter = footerModel::set,
            onContextCard = meterModel::loadLimits,
            limitMove = { limitMove },
            onMoveAccount = limitModel::move,
            limitStop = { limitStop },
            onContinueAtReset = limitModel::continueAtReset,
            onCancelContinue = limitModel::cancelContinue,
            heldUp = { heldUp },
            onLimitCard = limitModel::readAccounts,
            accountChoices = slots.tabAccountChoices?.let { choices ->
                { term -> choices(this, target.session, term) }
            },
            quoteSource = { quote, prompt ->
                ConversationQuoteSource.find(quote, prompt, items, agent, quoteWords)
            },
            onShowItem = { id ->
                if (rows.any { it.holds(id) }) reveal = ConversationReveal(id)
            },
            onDismissSending = viewModel::dismissSending,
            onTakeBack = if (canTakeBack) {
                { prompt -> viewModel.takeBack(prompt, onCompose) }
            } else {
                null
            },
            takingBack = { takingBack.value },
            ask = { ask },
            onAsked = viewModel::noteAsked,
            onAskGone = viewModel::forgetAsked,
            onOpenAgent = if (showsAgents) openAgent else null,
            onMarkRead = viewModel::markRead,
            onOpenTab = onOpenTerminal?.let { open ->
                { id -> viewModel.terminal(id)?.let(open) }
            },
            start = { startModifier ->
                val start by viewModel.start.collectAsStateWithLifecycle()
                LaunchedEffect(Unit) { viewModel.loadStart() }
                ConversationStartView(
                    start = start,
                    onOpen = onOpenTerminal?.let { open ->
                        { session -> viewModel.openSession(session, open) }
                    },
                    onTodo = { todo -> viewModel.startTodo(todo, onSend) },
                    modifier = startModifier
                )
            }
        )
    }
    val follow = slots.readingFollow()
    val readPrefix = "${target.terminal}:"
    Column(modifier) {
        Box(Modifier.weight(1f)) {
            ConversationVideosHost(target, state, actions, slots) {
                CompositionLocalProvider(
                    LocalListedAgents provides listed,
                    LocalAskedStep provides askedStep
                ) {
                    ConversationScreen(
                        state = state,
                        background = background,
                        actions = actions,
                        meter = meterState,
                        onReadUpTo = viewModel::markSeen,
                        reading = follow,
                        readingRow = follow?.source?.takeIf { it.startsWith(readPrefix) }
                            ?.removePrefix(readPrefix),
                        reveal = reveal,
                        pins = pinsModel.actions,
                        onHoldTurns = viewModel::holdTurns
                    )
                }
            }
            opened?.let { agent ->
                ConversationAgentChat(
                    target = target,
                    agent = agent,
                    background = background,
                    tab = actions,
                    onBack = { openAgent(null) }
                )
            }
            rewind.Shown(Modifier.align(Alignment.BottomCenter))
            if (rewindable) {
                ConversationCommandSheets(
                    asked = askedCommand,
                    onTake = viewModel::takeCommand,
                    items = state.items,
                    more = state.more,
                    loadingEarlier = state.loadingEarlier,
                    onEarlier = viewModel::loadEarlier,
                    readStatus = viewModel::readStatus,
                    onPick = { item -> rewind.ask(items, item) }
                )
            }
        }
        val question = rememberClosingQuestion(state)
        val asking = asks(state, question, away = opened != null)
        if (tray.isNotEmpty()) {
            val mainStep = remember(tray, state.working, state.needsYou, state.items) {
                val activity = WorkingActivity.of(state.items)
                    ?.let {
                        listOf(it.verb, it.subject).filter(String::isNotEmpty).joinToString(" ")
                    }
                ConversationAgentsTray.mainStep(tray, state.working, activity, state.needsYou)
            }
            ConversationTray(
                agents = tray,
                open = opened?.id,
                folded = agentsShown.folded,
                // The chat's own line says it while Claude works.
                mainStep = mainStep.takeUnless { state.working && opened == null },
                onOpen = { id -> openAgent(id.takeIf { it != opened?.id }) },
                onMain = { openAgent(null) },
                onFold = viewModel::foldAgents,
                modifier = Modifier
                    .background(conversationSurface(background))
                    .trayRoom(asking)
                    .verticalScroll(rememberScrollState())
            )
        }
        ConversationAskDock(
            state,
            actions,
            Modifier.background(conversationSurface(background)),
            question,
            away = opened != null
        )
        slots.speechBar(conversationSurface(background))
    }
}
