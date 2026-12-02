package cx.lpm.mobile.feature.terminal.conversation

import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.model.AgentState

/**
 * The conversation over an agent's terminal; [onShowTerminal] for what only it can
 * answer, [onCompose] to put text in the tab's composer. [background] is the
 * terminal's, behind a dark conversation.
 */
@Composable
internal fun ConversationRoute(
    target: ConversationTarget,
    background: Color,
    onOpenPath: (String) -> Unit,
    onCompose: (String) -> Unit,
    onShowTerminal: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: ConversationViewModel =
        hiltViewModel<ConversationViewModel, ConversationViewModel.Factory>(
            key = "conversation:${target.session}:${target.terminal}",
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
    val waiting = state.agent?.takeIf { it.state == AgentState.NeedsYou }
    if (waiting != null) {
        LaunchedEffect(waiting.id, waiting.since) { viewModel.followDialog(waiting.id) }
    }
    val (details, ask) = state.details to state.ask
    val (links, images) = state.links to state.images
    val showsImages = state.showsImages
    val actions = remember(
        viewModel, details, ask, links, images, showsImages, onOpenPath, onCompose, onShowTerminal
    ) {
        ConversationActions(
            onLoadEarlier = viewModel::loadEarlier,
            onLoadDetail = viewModel::loadDetail,
            detail = { viewModel.detail(details, it) },
            onOpenPath = onOpenPath,
            onCompose = onCompose,
            onShowTerminal = onShowTerminal,
            onPick = { option -> ask?.let { viewModel.pick(it, option) } },
            links = links,
            showsImages = showsImages,
            image = { item, index -> viewModel.image(images, item, index) },
            onLoadImage = viewModel::loadImage
        )
    }
    ConversationScreen(
        state = state,
        background = background,
        actions = actions,
        onReadUpTo = viewModel::markSeen,
        modifier = modifier
    )
}
