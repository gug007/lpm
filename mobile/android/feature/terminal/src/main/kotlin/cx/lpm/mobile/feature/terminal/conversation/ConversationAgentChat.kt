package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.TrayAgent
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.feature.terminal.undo.UndoTurnViewModel
import cx.lpm.mobile.feature.terminal.undo.undoTurnViewModel

/**
 * The own chat of an agent the tab's one sent off, over the tab's: what it was asked, each
 * step it took and what it found, under a bar back to main (iOS `ConversationAgentChat`).
 * [tab] are the tab's row actions, for what opens files and fills the composer.
 */
@Composable
internal fun ConversationAgentChat(
    target: ConversationTarget,
    agent: TrayAgent,
    background: Color,
    tab: ConversationActions,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: AgentChatViewModel = hiltViewModel<AgentChatViewModel, AgentChatViewModel.Factory>(
        key = "agent-chat:${target.session}:${target.terminal}:${agent.id}",
        creationCallback = { it.create(target, agent.id) }
    ),
    undoModel: UndoTurnViewModel = undoTurnViewModel(target)
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    LifecycleStartEffect(viewModel) {
        viewModel.watch()
        onStopOrDispose { viewModel.unwatch() }
    }
    val working = agent.state == TrayAgent.State.Working
    val list = state.list
    val rows = remember(list.items, working) { ConversationRow.rows(list.items, live = working) }
    val surface = conversationSurface(background)
    val fetched by rememberUpdatedState(state)
    // Equal while no new file comes in, so the rows aren't drawn again for each step.
    val links = remember(list.items) { ConversationFileLinks(list.items) }
    val actions = remember(viewModel, undoModel, tab, links) {
        ConversationActions(
            onLoadEarlier = viewModel::loadEarlier,
            onLoadDetail = viewModel::loadDetail,
            detail = { viewModel.detail(fetched, it) },
            onLoadWhole = viewModel::loadWhole,
            onCommandUnread = tab.onCommandUnread,
            onOpenPath = tab.onOpenPath,
            onReview = tab.onReview,
            projectPath = tab.projectPath,
            onCompose = tab.onCompose,
            cut = { item ->
                CutPrompt.of(
                    item,
                    whole = { viewModel.wholePrompt(fetched, item) },
                    read = { viewModel.readWholePrompt(item) },
                    onUnread = undoModel::promptUnread
                )
            },
            links = links,
            showsImages = viewModel.showsImages,
            image = { item, index -> viewModel.image(fetched, item, index) },
            onLoadImage = viewModel::loadImage,
            replyFooter = tab.replyFooter,
            onReplyFooter = tab.onReplyFooter
        )
    }
    // Its own opened rows: no new prompt comes in to shut them.
    ProvideOpenedRows(newestPrompt = null) {
        Column(
            modifier
                .fillMaxSize()
                .background(surface)
                .pointerInput(Unit) { detectTapGestures {} }
        ) {
            ConversationAgentBar(agent, onBack)
            HorizontalDivider(color = LpmTheme.colors.separator)
            Box(Modifier.weight(1f)) {
                if (!list.loaded && list.error == null) {
                    ConversationLoading(
                        Modifier
                            .align(Alignment.BottomCenter)
                            .padding(horizontal = 16.dp, vertical = ROW_GAP)
                            .readable()
                    )
                }
                val drawn = rememberViewRows(rows)
                val at = rememberLazyListState()
                val atEnd = { at.firstVisibleItemIndex == 0 }
                val indexOf by rememberUpdatedState { row: Any ->
                    val first = (if (list.loaded) 1 else 0) + (if (list.error != null) 1 else 0)
                    drawn.indexOfFirst { it.id == row }.takeIf { it >= 0 }
                        ?.let { first + drawn.lastIndex - it }
                }
                val held = remember(at) { ConversationHeldRow(at, atEnd, { indexOf(it) }) }
                HoldPlaceInViews(at, drawn, rows, ROW_GAP, atEnd = atEnd, indexOf = indexOf)
                LazyColumn(
                    modifier = Modifier.fillMaxSize().holdsRows(held),
                    state = at,
                    reverseLayout = true,
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = ROW_GAP),
                    verticalArrangement = Arrangement.spacedBy(ROW_GAP, Alignment.Top),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    if (list.loaded) {
                        item(key = "status") {
                            val main = providerMeta(tab.provider).short
                            ConversationAgentStatus(agent, main, Modifier.readable())
                        }
                    }
                    list.error?.let { error ->
                        item(key = "error") {
                            Text(
                                error,
                                Modifier.readable(),
                                style = LpmTheme.typography.footnote,
                                color = LpmTheme.colors.red
                            )
                        }
                    }
                    itemsIndexed(
                        drawn.asReversed(),
                        key = { _, row -> row.id },
                        contentType = { _, row -> row.row::class }
                    ) { index, row ->
                        HoldableRow(held, row.id) {
                            ConversationPlacedRow(
                                row,
                                above = drawn.getOrNull(drawn.lastIndex - index - 1),
                                gap = if (row.joinsAbove) 0.dp else ROW_GAP,
                                modifier = Modifier.readable()
                            ) {
                                ConversationRowView(row.row, live = working, actions = actions)
                            }
                        }
                    }
                    if (list.more) {
                        item(key = "earlier") {
                            ShowEarlier(
                                list.loadingEarlier,
                                enabled = true,
                                onLoad = viewModel::loadEarlier,
                                modifier = Modifier.readable()
                            )
                        }
                    }
                }
            }
        }
    }
}
