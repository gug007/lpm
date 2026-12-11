package cx.lpm.mobile.feature.projects.replies

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.model.ReplyShown
import cx.lpm.mobile.core.model.relativeAgo
import cx.lpm.mobile.core.navigation.ReplyKey
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.projects.ProjectsSlots
import cx.lpm.mobile.feature.projects.R

/** What a reply's screen does besides reading it aloud. */
@Immutable
class ReplyActions(
    val back: () -> Unit = {},
    val markRead: () -> Unit = {},
    val markUnread: () -> Unit = {},
    val openTab: (AgentReply) -> Unit = {},
    /** Shows the reply that came after the one on screen. */
    val show: (AgentReply) -> Unit = {},
    val media: ConversationMediaActions = ConversationMediaActions()
)

@Composable
fun ReplyRoute(
    key: ReplyKey,
    onBack: () -> Unit,
    onOpenTab: (AgentReply) -> Unit,
    onOpenFile: (String) -> Unit,
    modifier: Modifier = Modifier,
    slots: ProjectsSlots = ProjectsSlots(),
    viewModel: ReplyViewModel = hiltViewModel<ReplyViewModel, ReplyViewModel.Factory>(
        creationCallback = { it.create(key) }
    )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val haptics = LocalHapticFeedback.current
    fun tap() = haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
    state.reply?.text?.let { text ->
        LaunchedEffect(text, state.ready) { viewModel.loadMedia(text) }
    }
    val pictures = viewModel.pictures.pictures.collectAsStateWithLifecycle()
    val openFile by rememberUpdatedState(onOpenFile)
    val media = remember(viewModel, haptics) {
        ConversationMediaActions(
            picture = { pictures.value[it] },
            onLoadPicture = viewModel.pictures::load,
            onOpenPath = { path ->
                tap()
                openFile(path)
            }
        )
    }
    val messageReading = slots.messageReading
    ReplyScreen(
        state = state,
        reading = messageReading?.let { read ->
            { reply, text ->
                read("reply:" + reply.id, reply.row.title, reply.projectTitle, text, key.session)
            }
        },
        modifier = modifier,
        actions = ReplyActions(
            back = onBack,
            markRead = {
                tap()
                viewModel.markRead()
            },
            markUnread = {
                tap()
                viewModel.markUnread()
            },
            openTab = onOpenTab,
            show = viewModel::show,
            media = media
        ),
        speechBar = { slots.speechBar(LpmTheme.colors.systemGroupedBackground) }
    )
}

/**
 * A reply (iOS `ReplyScreen`): its state, title and whose it is, Listen, the answer as
 * Markdown with the pictures and videos it names, Mark as Read or Unread, and its tab to
 * open; "Reply Gone" once its agent is. It stays while its agent takes up something new,
 * which a line over it says.
 * [reading] reads the answer aloud, called only where the answer shows.
 */
@Composable
fun ReplyScreen(
    state: ReplyUiState,
    reading: (@Composable (AgentReply, String) -> MessageReading)?,
    modifier: Modifier = Modifier,
    actions: ReplyActions = ReplyActions(),
    speechBar: @Composable () -> Unit = {}
) {
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemGroupedBackground)
    ) {
        LpmTopBar(
            title = stringResource(R.string.reply_title),
            leading = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                    contentDescription = stringResource(R.string.back),
                    onClick = actions.back
                )
            }
        )
        Box(
            Modifier
                .weight(1f)
                .fillMaxWidth()
        ) {
            when (val shown = state.shown) {
                null -> Unit

                is ReplyShown.Reply -> Column(Modifier.fillMaxSize()) {
                    AnimatedContent(
                        shown.since,
                        transitionSpec = {
                            (fadeIn() togetherWith fadeOut()).using(SizeTransform())
                        },
                        contentKey = { it::class },
                        label = "since"
                    ) { since ->
                        ReplySinceBar(
                            providerMeta(shown.reply.row.provider).short,
                            since,
                            actions.show
                        )
                    }
                    ReplyContent(shown.reply, state, reading, actions)
                }

                is ReplyShown.Waiting -> ReplyWaiting(
                    shown.reply,
                    onOpenTab = { actions.openTab(shown.reply) },
                    modifier = Modifier.align(Alignment.Center)
                )

                ReplyShown.Gone -> EmptyState(
                    title = stringResource(R.string.reply_gone),
                    icon = painterResource(DesignR.drawable.ic_inbox),
                    description = stringResource(R.string.reply_gone_hint),
                    modifier = Modifier.align(Alignment.Center)
                )
            }
        }
        Box(Modifier.windowInsetsPadding(WindowInsets.navigationBars)) { speechBar() }
    }
}

@Composable
private fun ReplyContent(
    reply: AgentReply,
    state: ReplyUiState,
    reading: (@Composable (AgentReply, String) -> MessageReading)?,
    actions: ReplyActions
) {
    val colors = LpmTheme.colors
    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 12.dp)
    ) {
        ReplyStateChip(reply)
        Text(
            text = reply.row.title,
            style = LpmTheme.typography.title2.copy(fontWeight = FontWeight.Bold),
            color = colors.label,
            modifier = Modifier.padding(top = 10.dp)
        )
        ReplyMeta(reply, Modifier.padding(top = 4.dp))
        val text = reply.text
        if (text != null) {
            ReplyAnswer(reply, text, reading)
            ReplyMedia(state.media, actions.media)
        } else {
            Text(
                text = stringResource(R.string.reply_not_here, state.deviceNoun),
                style = LpmTheme.typography.body,
                color = colors.secondaryLabel,
                modifier = Modifier.padding(top = 16.dp)
            )
        }
        // Once its agent has gone on, read or not is about what it's at now.
        val newest = state.since == ReplyShown.Since.Nothing
        if (newest) {
            ReplyReadControl(
                project = reply.projectTitle,
                state = state,
                onMarkRead = actions.markRead,
                onMarkUnread = actions.markUnread,
                modifier = Modifier.padding(top = 24.dp)
            )
        }
        ReplyOpenTabRow(
            project = reply.projectTitle,
            unread = newest && reply.unread,
            onClick = { actions.openTab(reply) },
            modifier = Modifier.padding(top = if (newest) 10.dp else 24.dp)
        )
    }
}

/** "<project> · <agent> · 9m ago", ticking each minute on its own. */
@Composable
private fun ReplyMeta(reply: AgentReply, modifier: Modifier = Modifier) {
    val now = tickingNow(periodMs = 60_000)
    Text(
        text = stringResource(
            R.string.reply_meta,
            reply.projectTitle,
            reply.row.provider,
            relativeAgo(reply.at / 1000, now / 1000)
        ),
        style = LpmTheme.typography.subheadline,
        color = LpmTheme.colors.secondaryLabel,
        modifier = modifier
    )
}
