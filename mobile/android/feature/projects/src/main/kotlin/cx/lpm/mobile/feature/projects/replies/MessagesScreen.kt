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
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.navigation.MessagesKey
import cx.lpm.mobile.feature.projects.R

/** What Messages does: back, open a reply, and mark one or all read. */
@Immutable
class MessagesActions(
    val back: () -> Unit = {},
    val open: (AgentReply) -> Unit = {},
    val toggleRead: (AgentReply) -> Unit = {},
    val markAllRead: () -> Unit = {},
    val catchUp: () -> Unit = {}
)

@Composable
fun MessagesRoute(
    key: MessagesKey,
    onBack: () -> Unit,
    onOpen: (AgentReply) -> Unit,
    onCatchUp: () -> Unit,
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
            toggleRead = {
                tap()
                if (it.unread) viewModel.markRead(it) else viewModel.markUnread(it)
            },
            markAllRead = {
                tap()
                viewModel.markAllRead()
            },
            catchUp = {
                tap()
                onCatchUp()
            }
        )
    )
}

/**
 * Every reply this Mac's agents left (iOS `MessagesScreen`), unread first, each opening
 * its session, with Mark All Read at the top where the Mac keeps what's read.
 */
@Composable
fun MessagesScreen(
    state: MessagesUiState,
    modifier: Modifier = Modifier,
    actions: MessagesActions = MessagesActions()
) {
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
                    contentDescription = stringResource(R.string.back),
                    onClick = actions.back
                )
            },
            trailing = if (state.marksSeen) {
                {
                    GlassCapsuleButton(
                        text = stringResource(R.string.messages_mark_all_read),
                        onClick = actions.markAllRead,
                        enabled = state.unread.isNotEmpty(),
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
                MessagesList(state, actions)
            }
        }
    }
}

@Composable
private fun MessagesList(state: MessagesUiState, actions: MessagesActions) {
    val footer = stringResource(R.string.messages_footer, state.macNoun).takeIf { state.marksSeen }
    val sections = listOfNotNull(
        state.unread.takeIf { it.isNotEmpty() }
            ?.let { stringResource(R.string.messages_unread, it.size) to it },
        state.read.takeIf { it.isNotEmpty() }?.let { stringResource(R.string.messages_read) to it }
    )
    Column(
        Modifier
            .underTabBar()
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(top = 8.dp, bottom = LocalTabBarRoom.current)
    ) {
        if (state.unread.isNotEmpty()) {
            ListSection { CatchUpButton(state.unread.size, actions.catchUp) }
        }
        sections.forEachIndexed { i, (header, replies) ->
            ListSection(
                header = header,
                headerStyle = ListHeaderStyle.Title,
                footer = footer.takeIf { i == sections.lastIndex }
            ) {
                replies.forEach { reply ->
                    key(reply.id) {
                        MessageRow(
                            reply = reply,
                            onOpen = { actions.open(reply) },
                            onToggleRead = { actions.toggleRead(reply) }
                                .takeIf { state.canToggleRead(reply) }
                        )
                    }
                }
            }
        }
    }
}
