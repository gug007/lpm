package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ReadingFollow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationNotices
import cx.lpm.mobile.core.model.WorkingActivity
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch

/** The widest a conversation's lines get: what a reader takes in at once, with its margins. */
private val MAX_WIDTH = 680.dp
private val SIDE_MARGIN = 16.dp
internal val ROW_GAP = 14.dp
private val END_MARKER = 1.dp

/** What a conversation is drawn on: the terminal's [background] when it's dark. */
@Composable
@ReadOnlyComposable
internal fun conversationSurface(background: Color): Color =
    LpmTheme.colors.let { if (it.isDark) background else it.systemBackground }

/**
 * An agent tab as a conversation instead of a terminal: what was asked, what the agent
 * said, and a line for each thing it did. It covers the terminal, which stays live
 * underneath, so the composer below goes on sending to the same tab. Dark, it keeps
 * the terminal's [background]. [onReadUpTo] hears the newest entry the reader has had
 * on screen. [meter] goes on the newest compacted notice. [reading] follows a reply
 * read aloud, the one in row [readingRow]. Each new [reveal] brings its row to the top.
 * [pins] keeps the messages pinned. [onHoldTurns] hears the turns not to fold, as the
 * reader stayed in them when they sent a prompt.
 */
@Composable
internal fun ConversationScreen(
    state: ConversationUiState,
    background: Color,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    meter: ConversationMeterState = ConversationMeterState(),
    onReadUpTo: (String) -> Unit = {},
    reading: ReadingFollow? = null,
    readingRow: String? = null,
    reveal: ConversationReveal? = null,
    pins: ConversationPinActions = remember { ConversationPinActions() },
    onHoldTurns: (Set<String>) -> Unit = {}
) {
    val colors = LpmTheme.colors
    val stay = remember { ConversationStay() }
    // A touch between the rows isn't one for the terminal underneath.
    Box(
        modifier
            .fillMaxSize()
            .background(conversationSurface(background))
            .pointerInput(Unit) { detectTapGestures {} }
    ) {
        ProvideOpenedRows(
            remember(state.items) { state.items.lastOrNull { it.isPrompt }?.id },
            reading = stay.on
        ) {
            Rows(
                rememberViewed(state),
                actions,
                meter,
                onReadUpTo,
                reading,
                readingRow,
                reveal,
                pins,
                stay,
                onHoldTurns
            )
        }
        // Over the empty list, so what the agent asks before it starts takes taps.
        if (state.isEmpty) {
            if (state.error == null && !state.loaded && state.connected) {
                ConversationLoading(
                    Modifier
                        .align(Alignment.BottomCenter)
                        .padding(horizontal = SIDE_MARGIN, vertical = ROW_GAP)
                        .readable()
                )
            } else {
                ConversationPlaceholder(state, actions, Modifier.align(Alignment.Center))
            }
        }
    }
}

/**
 * Laid out from the end up, so a list at its end stays there as it grows and one
 * scrolled back to read stays where it is, earlier entries included.
 */
@Composable
private fun Rows(
    viewed: ConversationViewed,
    actions: ConversationActions,
    meter: ConversationMeterState,
    onReadUpTo: (String) -> Unit,
    reading: ReadingFollow?,
    readingRow: String?,
    reveal: ConversationReveal?,
    pins: ConversationPinActions,
    stay: ConversationStay,
    onHoldTurns: (Set<String>) -> Unit
) {
    val state = viewed.state
    val list = rememberLazyListState()
    FollowReading(list, reading) { readingRow?.let { listIndexOf(state, it) } }
    val pinned = state.placed.isNotEmpty()
    val room = if (pinned) ROW_GAP else PinnedPrompt.room()
    val follow = rememberConversationFollow(list, END_MARKER + ROW_GAP, room)
    val pinning = rememberConversationPinning(state, pins)
    val scope = rememberCoroutineScope()
    val entries by rememberUpdatedState(state.items)
    val sending by rememberUpdatedState(state.sending.any { it.onItsWay && !it.stay })
    val seen by rememberUpdatedState(onReadUpTo)
    // Only scrolling decides where the reader is.
    LaunchedEffect(follow) {
        var was = false
        snapshotFlow { list.isScrollInProgress to follow.nearEnd }.collect { (scrolling, _) ->
            if (scrolling || was) follow.scrolled()
            was = scrolling
        }
    }
    LaunchedEffect(follow) {
        snapshotFlow { follow.atEnd }.collect { now ->
            follow.leftAt = if (now) null else entries.lastOrNull()?.id
        }
    }
    FollowStay(stay, state, follow, onHoldTurns)
    // Sending takes the reader back to the end, wherever they are. Launched, as a scroll
    // another one cuts short ends whoever waits on it.
    LaunchedEffect(follow) {
        snapshotFlow { sending }.drop(1).filter { it }.collect { launch { follow.toEnd() } }
    }
    // Where the screen opens: what came in since the last look, at the top. Once, so a
    // turned screen stays where the reader took it.
    val newEntry = state.newEntry
    var opened by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(newEntry, state.newRow != null) {
        if (newEntry == opened) return@LaunchedEffect
        val at = state.newRow?.let { listIndexOf(state, it) } ?: return@LaunchedEffect
        opened = newEntry
        follow.open(at)
    }
    HoldPlaceInViews(
        list,
        viewed.drawn,
        viewed.all,
        room,
        atEnd = { follow.atEnd },
        indexOf = { listIndexOf(state, it) },
        onHold = { scope.launch { follow.held() } }
    )
    ConversationReveals(reveal, viewed, follow, ::listIndexOf)
    ConversationReplyLands(viewed, follow, ::listIndexOf)
    // Room taken by the keyboard or a question, or given back, keeps the end in view.
    LaunchedEffect(follow) {
        snapshotFlow { list.layoutInfo.viewportSize }.drop(1).collect {
            if (follow.atEnd && follow.heading == null) launch { list.scrollToItem(0) }
        }
    }
    // What, landing, takes the reader to the end while they're at it.
    val landed =
        listOf(
            state.items.lastOrNull(),
            state.items.size,
            state.sending.size,
            state.agent?.state,
            state.ask
        )
    LaunchedEffect(landed) {
        if (follow.atEnd && follow.heading == null) list.animateScrollToItem(0)
    }
    // The newest row growing in place does the same. Laid out from the end, the end
    // stays put as it grows; this takes in a reader a line or two above it.
    val newest by rememberUpdatedState(state.rows.lastOrNull()?.id)
    LaunchedEffect(follow) {
        var was: Pair<String?, Int>? = null
        snapshotFlow {
            val key = newest
            key to (list.layoutInfo.visibleItemsInfo.firstOrNull { it.key == key }?.size ?: 0)
        }.collect { now ->
            val grew = was?.first == now.first && now.second > (was?.second ?: 0)
            was = now
            if (grew && follow.atEnd && follow.heading == null) {
                launch { list.animateScrollToItem(0) }
            }
        }
    }
    // What came before is asked for while about three screens of rows are still above
    // the reader, so a fast scroll back doesn't wait at the start for it. Once for each
    // first entry: after a failure, Show Earlier asks again.
    val canLoadEarlier by rememberUpdatedState(
        state.more && !state.loadingEarlier && state.connected
    )
    val firstEntry by rememberUpdatedState(state.items.firstOrNull()?.id)
    val loadEarlier by rememberUpdatedState(actions.onLoadEarlier)
    LaunchedEffect(list) {
        var asked: String? = null
        snapshotFlow {
            val shown = list.layoutInfo.visibleItemsInfo
            val top = shown.lastOrNull()?.index
            val near = top != null &&
                list.layoutInfo.totalItemsCount - 1 - top <=
                maxOf(AHEAD_ROWS, shown.size * AHEAD_SCREENS)
            (near && canLoadEarlier) to firstEntry
        }.collect { (near, first) ->
            if (near && first != null && first != asked) {
                asked = first
                loadEarlier()
            }
        }
    }
    // Once the end has been on screen a moment: passing by on the way to where the
    // screen opens isn't reading it.
    val seesEnd by remember(follow) { derivedStateOf { follow.seesEnd } }
    val last = state.items.lastOrNull()?.id
    LaunchedEffect(seesEnd, last) {
        if (seesEnd && last != null) {
            delay(SEEN_AFTER_MS)
            seen(last)
        }
    }
    val readyVideo = rememberAgentVideoReady(state.agentVideos, seesEnd)
    val lift = readingLift(reading)
    val toRow = { row: String ->
        val at = listIndexOf(state, row)
        if (at != null) scope.launch { follow.open(at) }
        Unit
    }
    PinnedChat(
        pinning,
        bar = {
            ConversationPins(
                state,
                list,
                follow,
                pinning,
                pins,
                seesEnd,
                toRow,
                ::listIndexOf
            )
        }
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize().onGloballyPositioned { pinning.list = it },
            state = list,
            reverseLayout = true,
            contentPadding = PaddingValues(horizontal = SIDE_MARGIN, vertical = ROW_GAP),
            verticalArrangement = Arrangement.spacedBy(ROW_GAP, Alignment.Top),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // What the list is held by while it's at its end.
            item(key = "end") { Spacer(Modifier.height(END_MARKER)) }
            atWork(state)?.let { agent ->
                item(key = "status") {
                    if (!state.ahead) {
                        ConversationStatus(
                            agent,
                            activity = remember(state.items) { WorkingActivity.of(state.items) },
                            tokens = remember(state.items) { WorkingActivity.tokens(state.items) },
                            heldUp = state.heldUp,
                            modifier = Modifier.readable()
                        )
                    }
                }
            }
            if (state.awaitingShown) {
                item(key = "awaiting") { ConversationAwaiting(Modifier.readable()) }
            }
            items(state.sending.asReversed(), key = { "sending:${it.id}" }) { prompt ->
                ConversationPendingPrompt(
                    prompt,
                    modifier = Modifier.readable(),
                    agent = actions.agent,
                    links = remember(actions) { actions.promptLinks(null) },
                    onRetry = {
                        if (actions.onSend(prompt.text)) actions.onDismissSending(prompt.id)
                    },
                    onCloseAndSend = {
                        if (actions.onCloseAndSend(prompt.text)) actions.onDismissSending(prompt.id)
                    },
                    onEdit = {
                        actions.onCompose(prompt.text)
                        actions.onDismissSending(prompt.id)
                    },
                    onShowTerminal = actions.onShowTerminal,
                    onDismiss = { actions.onDismissSending(prompt.id) },
                    onTakeBack = actions.onTakeBack?.let { take -> { take(prompt) } },
                    takingBack = actions.takingBack()
                )
            }
            if (state.marksReadAlone) {
                item(key = "read") {
                    Box(Modifier.readable(), contentAlignment = Alignment.CenterEnd) {
                        state.readMark?.let { ConversationReadMark(it, actions.onMarkRead) }
                    }
                }
            }
            state.plan?.let { todos ->
                item(key = "plan") {
                    ConversationPlanCard(
                        todos,
                        Modifier.readable(),
                        turn = state.liveTurn.orEmpty()
                    )
                }
            }
            val rows = viewed.drawn
            itemsIndexed(
                rows.asReversed(),
                key = { _, drawn -> drawn.id },
                contentType = { _, drawn -> drawn.row::class }
            ) { at, drawn ->
                val row = drawn.row
                val above = rows.getOrNull(rows.lastIndex - at - 1)
                val startsNew = row.id == state.newRow
                ConversationPlacedRow(
                    drawn,
                    above,
                    gap = viewRowGapAbove(above, drawn, startsNew),
                    modifier = Modifier.readable(),
                    startsNew = startsNew
                ) {
                    // Only the row with the previewed edit is given it, so a new one
                    // leaves the others as they are.
                    ConversationRowView(
                        row,
                        live = state.paced,
                        actions = actions,
                        next = !state.paced && row.id == state.items.lastOrNull()?.id,
                        stoppedAfter = state.stopped[row.id],
                        meter = meter.takeIf { row.id == state.compacted },
                        preview = state.preview?.takeIf { row.holds(it) },
                        readMark = state.readMark.takeIf { row.id == state.reply }
                    )
                }
            }
            if (state.more) {
                item(key = "earlier") {
                    ShowEarlier(
                        state.loadingEarlier,
                        state.connected,
                        actions.onLoadEarlier,
                        Modifier.readable()
                    )
                }
            }
        }
        AnimatedVisibility(
            visible = !follow.atEnd && follow.heading == null,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .offset { IntOffset(0, -lift.value.roundToPx()) }
                .padding(start = 24.dp, end = 24.dp, bottom = 10.dp),
            enter = fadeIn(tween(150)) + scaleIn(tween(150), initialScale = 0.85f),
            exit = fadeOut(tween(150)) + scaleOut(tween(150), targetScale = 0.85f)
        ) {
            val count = viewed.unseen(follow.leftAt)
            JumpToEndButton(
                count = count,
                newest = viewed.newest.takeIf { count > 0 },
                sent = stay.note(state.sending),
                onClick = { scope.launch { follow.toEnd() } },
                ready = readyVideo.row(state.rows)?.let { row ->
                    {
                        readyVideo.seen()
                        toRow(row)
                    }
                }
            )
        }
        if (!pinned) {
            ConversationPinnedPromptOver(
                list,
                state.rows,
                room,
                seesEnd,
                toRow,
                Modifier.align(Alignment.TopCenter)
            )
        }
    }
}

/** The list under its [bar], the prompt line while there are pins, whose coming and going leaves the end where it is. */
@Composable
private fun PinnedChat(
    pinning: ConversationPinning,
    bar: @Composable () -> Unit,
    chat: @Composable BoxScope.() -> Unit
) = CompositionLocalProvider(LocalPinning provides pinning) {
    Column(Modifier.fillMaxSize()) {
        bar()
        Box(Modifier.weight(1f).fillMaxWidth(), content = chat)
    }
}

private const val SEEN_AFTER_MS = 600L
private const val AHEAD_SCREENS = 3
private const val AHEAD_ROWS = 8

/** A line a reader takes in at once, on a tablet or a phone on its side. */
internal fun Modifier.readable(): Modifier =
    widthIn(max = MAX_WIDTH - SIDE_MARGIN * 2).fillMaxWidth()

/** The agent the status is of, which only has one while it works. */
private fun atWork(state: ConversationUiState) = state.agent?.takeIf {
    state.working && !ConversationNotices.died(state.items, codex = it.provider == "Codex")
}

/**
 * The list index of the newest row: after the end, the status, the lines awaiting an
 * answer, what's sending, Mark as Read on its own and the plan pinned above it.
 */
private fun firstRowIndex(state: ConversationUiState): Int =
    1 + (if (atWork(state) != null) 1 else 0) +
        (if (state.awaitingShown) 1 else 0) + state.sending.size +
        (if (state.marksReadAlone) 1 else 0) + (if (state.plan != null) 1 else 0)

/** The list index of row [id], the list running newest first; null while it isn't loaded. */
private fun listIndexOf(state: ConversationUiState, id: String): Int? =
    state.rows.indexOfFirst { it.id == id }.takeIf { it >= 0 }
        ?.let { at -> firstRowIndex(state) + state.rows.lastIndex - at }
