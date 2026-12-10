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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.ReadingFollow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ClosingQuestion
import cx.lpm.mobile.core.model.ConversationAsk
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.WorkingActivity
import cx.lpm.mobile.feature.terminal.R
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
    reveal: ConversationReveal? = null
) {
    val colors = LpmTheme.colors
    // A touch between the rows isn't one for the terminal underneath.
    Box(
        modifier
            .fillMaxSize()
            .background(conversationSurface(background))
            .pointerInput(Unit) { detectTapGestures {} }
    ) {
        ProvideOpenedRows(remember(state.items) { state.items.lastOrNull { it.isPrompt }?.id }) {
            Rows(state, actions, meter, onReadUpTo, reading, readingRow, reveal)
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
    state: ConversationUiState,
    actions: ConversationActions,
    meter: ConversationMeterState,
    onReadUpTo: (String) -> Unit,
    reading: ReadingFollow?,
    readingRow: String?,
    reveal: ConversationReveal?
) {
    val list = rememberLazyListState()
    // A finished reply that ends on a question waits on the reader: a row when its
    // words offer answers to tap.
    val lastItem = state.items.lastOrNull()
    val quiet = !state.live && !state.ahead && state.sending.isEmpty()
    val asked = remember(lastItem, quiet) {
        (lastItem?.kind as? ConversationItem.Kind.Text)?.takeIf {
            quiet
        }?.let { ClosingQuestion.of(it.text) }?.takeIf { it.options.isNotEmpty() }
    }
    val showsAsked = asked != null
    FollowReading(list, reading) { readingRow?.let { listIndexOf(state, showsAsked, it) } }
    val follow = rememberConversationFollow(list, END_MARKER + ROW_GAP, PinnedPrompt.room())
    val scope = rememberCoroutineScope()
    val entries by rememberUpdatedState(state.items)
    val sending by rememberUpdatedState(state.sending.any { !it.failed })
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
    // Sending takes the reader back to the end, wherever they are.
    LaunchedEffect(follow) {
        snapshotFlow { sending }.drop(1).filter { it }.collect { follow.toEnd() }
    }
    // Where the screen opens: what came in since the last look, at the top. Once, so a
    // turned screen stays where the reader took it.
    val newRow = state.newRow
    var opened by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(newRow) {
        val at = newRow?.takeIf { it != opened }?.let { listIndexOf(state, showsAsked, it) }
            ?: return@LaunchedEffect
        opened = newRow
        follow.open(at)
    }
    LaunchedEffect(reveal) {
        reveal?.let { listIndexOf(state, showsAsked, it.id) }?.let { follow.open(it) }
    }
    // Room taken by the keyboard, or given back, keeps the end in view.
    LaunchedEffect(follow) {
        snapshotFlow { list.layoutInfo.viewportSize }.drop(1).collect {
            if (follow.atEnd && follow.heading != ConversationFollow.Heading.Start) {
                list.scrollToItem(0)
            }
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
        if (follow.atEnd &&
            follow.heading != ConversationFollow.Heading.Start
        ) {
            list.animateScrollToItem(0)
        }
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
            if (grew && follow.atEnd && follow.heading == null) list.animateScrollToItem(0)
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
    val lift = readingLift(reading)
    val compact = compactChat()
    val askedBy = actions.agent ?: stringResource(R.string.conversation_asked_agent)
    Box(Modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            state = list,
            reverseLayout = true,
            contentPadding = PaddingValues(horizontal = SIDE_MARGIN, vertical = ROW_GAP),
            verticalArrangement = Arrangement.spacedBy(ROW_GAP, Alignment.Top),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // What the list is held by while it's at its end.
            item(key = "end") { Spacer(Modifier.height(END_MARKER)) }
            asked?.let { question ->
                item(key = "asked") {
                    ConversationAskedReply(
                        askedBy,
                        question,
                        onSend = actions.onSend,
                        onAnswer = actions.onFocusComposer,
                        modifier = Modifier.readable()
                    )
                }
            }
            state.start?.takeIf { state.items.isNotEmpty() }?.let { start ->
                item(key = "start") { ConversationStartAsk(start, actions, Modifier.readable()) }
            }
            state.agent?.let { agent ->
                item(key = "status") {
                    val step = remember(state.items) { ConversationAsk.askedStep(state.items) }
                    if (!state.ahead) {
                        ConversationStatus(
                            agent,
                            state.ask,
                            step,
                            actions,
                            Modifier.readable(),
                            activity = remember(state.items) { WorkingActivity.of(state.items) },
                            tokens = remember(state.items) { WorkingActivity.tokens(state.items) },
                            screen = state.screen,
                            question = waitingQuestion(state)
                        )
                    }
                }
            }
            if (state.awaiting) {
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
                    onEdit = {
                        actions.onCompose(prompt.text)
                        actions.onDismissSending(prompt.id)
                    },
                    onDismiss = { actions.onDismissSending(prompt.id) }
                )
            }
            state.plan?.let { todos ->
                item(key = "plan") { ConversationPlanCard(todos, Modifier.readable()) }
            }
            val rows = state.rows
            itemsIndexed(
                rows.asReversed(),
                key = { _, row -> row.id },
                contentType = { _, row -> row::class }
            ) { at, row ->
                val above = rows.getOrNull(rows.lastIndex - at - 1)
                Column(
                    Modifier
                        .readable()
                        .gapAbove(rowGapAbove(above, row, compact && row.id != state.newRow)),
                    verticalArrangement = Arrangement.spacedBy(ROW_GAP)
                ) {
                    if (row.id == state.newRow) ConversationNewDivider()
                    // Only the row with the previewed edit is given it, so a new one
                    // leaves the others as they are.
                    ConversationRowView(
                        row,
                        live = state.paced,
                        actions = actions,
                        next = !state.paced && row.id == state.items.lastOrNull()?.id,
                        stoppedAfter = state.stopped[row.id],
                        meter = meter.takeIf { row.id == state.compacted },
                        preview = state.preview?.takeIf { row.holds(it) }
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
            val count = unseen(state.items, follow.leftAt)
            JumpToEndButton(
                count = count,
                newest = state.items.lastOrNull()?.takeIf { count > 0 }?.preview(),
                needsYou = state.needsYou,
                question = state.ask?.read?.dialog?.question,
                onClick = { scope.launch { follow.toEnd() } }
            )
        }
        ConversationPinnedPromptOver(list, state.rows) { row ->
            val at = listIndexOf(state, showsAsked, row)
            if (at != null) scope.launch { follow.open(at) }
        }
    }
}

private const val SEEN_AFTER_MS = 600L
private const val AHEAD_SCREENS = 3
private const val AHEAD_ROWS = 8

/** A line a reader takes in at once, on a tablet or a phone on its side. */
internal fun Modifier.readable(): Modifier =
    widthIn(max = MAX_WIDTH - SIDE_MARGIN * 2).fillMaxWidth()

/**
 * The list index of the newest row: after the end, the question [asked] when it shows,
 * the status, the lines awaiting an answer, what's sending and the plan pinned above it.
 */
private fun firstRowIndex(state: ConversationUiState, asked: Boolean): Int =
    1 + (if (asked) 1 else 0) + (if (state.agent != null) 1 else 0) +
        (if (state.awaiting) 1 else 0) + state.sending.size + (if (state.plan != null) 1 else 0)

/** The list index of row [id], the list running newest first; null while it isn't loaded. */
private fun listIndexOf(state: ConversationUiState, asked: Boolean, id: String): Int? =
    state.rows.indexOfFirst { it.id == id }.takeIf { it >= 0 }
        ?.let { at -> firstRowIndex(state, asked) + state.rows.lastIndex - at }

/** How many entries came in since the reader left the end. */
private fun unseen(items: List<ConversationItem>, leftAt: String?): Int {
    val at = leftAt?.let { id -> items.indexOfLast { it.id == id } } ?: return 0
    return if (at < 0) 0 else items.size - 1 - at
}

/** Above a conversation's oldest entry shown, while there are earlier ones to load. */
@Composable
internal fun ShowEarlier(
    loading: Boolean,
    enabled: Boolean,
    onLoad: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(modifier, contentAlignment = Alignment.Center) {
        CapsuleButton(
            text = stringResource(R.string.conversation_show_earlier),
            onClick = onLoad,
            enabled = !loading && enabled,
            color = LpmTheme.colors.label,
            leading = if (loading) {
                { ActivityIndicator(size = ActivityIndicatorSize.Small) }
            } else {
                null
            }
        )
    }
}
