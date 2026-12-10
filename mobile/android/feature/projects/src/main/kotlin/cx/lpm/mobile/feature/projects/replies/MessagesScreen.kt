package cx.lpm.mobile.feature.projects.replies

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.navigation.MessagesKey
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.projects.R

/** What Messages does: back, open a reply, and mark one or all read. */
@Immutable
class MessagesActions(
    val back: () -> Unit = {},
    val open: (AgentReply) -> Unit = {},
    val markRead: (AgentReply) -> Unit = {},
    val markUnread: (AgentReply) -> Unit = {},
    val markAllRead: () -> Unit = {}
)

@Composable
fun MessagesRoute(
    key: MessagesKey,
    onBack: () -> Unit,
    onOpen: (AgentReply) -> Unit,
    modifier: Modifier = Modifier,
    viewModel: MessagesViewModel = hiltViewModel<MessagesViewModel, MessagesViewModel.Factory>(
        creationCallback = { it.create(key) }
    )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val haptics = LocalHapticFeedback.current
    fun tap() = haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
    MessagesScreen(
        state = state,
        modifier = modifier,
        actions = MessagesActions(
            back = onBack,
            open = onOpen,
            markRead = {
                tap()
                viewModel.markRead(it)
            },
            markUnread = {
                tap()
                viewModel.markUnread(it)
            },
            markAllRead = { if (viewModel.markAllRead()) tap() }
        )
    )
}

/**
 * Every reply this Mac's agents left (iOS `MessagesScreen`), unread first, each opening
 * to read, with Mark All Read at the top where the Mac keeps what's read.
 */
@Composable
fun MessagesScreen(
    state: MessagesUiState,
    modifier: Modifier = Modifier,
    actions: MessagesActions = MessagesActions()
) {
    val now = tickingNow()
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemGroupedBackground)
    ) {
        LpmTopBar(
            title = stringResource(R.string.messages_title),
            leading = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                    contentDescription = stringResource(R.string.messages_back),
                    onClick = actions.back
                )
            },
            trailing = if (state.marks) {
                {
                    GlassCapsuleButton(
                        text = stringResource(R.string.messages_mark_all_read),
                        onClick = actions.markAllRead,
                        enabled = state.unread.any(state::canMarkRead),
                        textStyle = LpmTheme.typography.subheadline
                    )
                }
            } else {
                null
            }
        )
        Box(Modifier.weight(1f)) {
            if (state.empty) {
                EmptyState(
                    title = stringResource(R.string.messages_none),
                    icon = painterResource(DesignR.drawable.ic_forum),
                    description = stringResource(R.string.messages_none_hint),
                    modifier = Modifier.align(Alignment.Center)
                )
            } else {
                MessagesList(state, now, actions)
            }
        }
    }
}

@Composable
private fun MessagesList(state: MessagesUiState, now: Long, actions: MessagesActions) {
    val footer = stringResource(R.string.messages_footer, state.macNoun).takeIf { state.marks }
    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(top = 8.dp)
    ) {
        if (state.unread.isNotEmpty()) {
            ListSection(
                header = stringResource(R.string.messages_unread, state.unread.size),
                headerStyle = ListHeaderStyle.Title,
                footer = footer.takeIf { state.read.isEmpty() }
            ) {
                state.unread.forEach { key(it.id) { ReplyRow(it, state, now, actions) } }
            }
        }
        if (state.read.isNotEmpty()) {
            ListSection(
                header = stringResource(R.string.messages_read),
                headerStyle = ListHeaderStyle.Title,
                footer = footer
            ) {
                state.read.forEach { key(it.id) { ReplyRow(it, state, now, actions) } }
            }
        }
    }
}

@Composable
private fun ReplyRow(
    reply: AgentReply,
    state: MessagesUiState,
    now: Long,
    actions: MessagesActions
) {
    MessageRow(
        reply = reply,
        now = now,
        onOpen = { actions.open(reply) },
        onMarkRead = if (state.canMarkRead(reply)) ({ actions.markRead(reply) }) else null,
        onMarkUnread = if (state.canMarkUnread(reply)) ({ actions.markUnread(reply) }) else null
    )
}
