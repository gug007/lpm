package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import cx.lpm.mobile.feature.terminal.TerminalSlots

/**
 * A chat's videos of its answers (iOS `ConversationVideosLayer`): what their buttons and
 * figures in [content] read, the sheet that asks how far one goes, and the player.
 */
@Composable
internal fun ConversationVideosHost(
    target: ConversationTarget,
    state: ConversationUiState,
    actions: ConversationActions,
    slots: TerminalSlots,
    viewModel: ConversationVideosViewModel =
        hiltViewModel<ConversationVideosViewModel, ConversationVideosViewModel.Factory>(
            key = "conversation-videos:${target.session}:${target.terminal}",
            creationCallback = { it.create(target) }
        ),
    content: @Composable () -> Unit
) {
    var asking by rememberSaveable { mutableStateOf<String?>(null) }
    var watching by rememberSaveable { mutableStateOf<String?>(null) }
    val agent = remember(state.agentVideos) { state.agentVideos.associateBy { it.id } }
    val videos = remember { ConversationVideos().also { it.agent = agent } }
    val made = remember(state.videos) { state.videos?.associateBy { it.item } }
    SideEffect {
        videos.made = made
        videos.agent = agent
        videos.off = state.videosOff
        videos.ask = { asking = it }
        videos.refuse = viewModel::refuse
        videos.watch = { watching = it.id }
        videos.start = viewModel::start
        videos.remake = viewModel::remake
        videos.remove = viewModel::remove
    }
    CompositionLocalProvider(LocalVideos provides videos, content = content)
    asking?.let { item ->
        AnswerVideoSheet(
            depth = viewModel.depth,
            quality = viewModel.quality,
            onStart = { depth, quality ->
                viewModel.depth = depth
                viewModel.start(item, depth, quality)
            },
            onDismiss = { asking = null }
        )
    }
    val player = slots.videoPlayer
    // One taken away on another device closes here.
    val open = watching?.let { id -> state.videos?.firstOrNull { it.id == id } }
    if (open != null && player != null) {
        AnswerVideoPlayer(
            video = open,
            media = actions.media,
            onAsk = actions.onCompose,
            onAgain = { viewModel.start(open.item, open.depth, open.quality) },
            onRemake = { viewModel.remake(open, it) },
            onRemove = { viewModel.remove(open.id) },
            onDismiss = { watching = null }
        ) { path, playback, modifier, still ->
            player(target.session, target.project, path, playback, modifier, still)
        }
    }
}
