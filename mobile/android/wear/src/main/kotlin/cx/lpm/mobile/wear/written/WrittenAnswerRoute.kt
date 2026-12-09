package cx.lpm.mobile.wear.written

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.ui.PlayFeedback

/** Words for a button wired to the phone; once answered, back to the list. */
@Composable
fun WrittenAnswerRoute(
    item: WatchItem,
    button: WatchButton,
    onDone: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: WrittenAnswerViewModel =
        hiltViewModel<WrittenAnswerViewModel, WrittenAnswerViewModel.Factory>(
            creationCallback = { it.create(item, button) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    PlayFeedback(state.feedback)
    WrittenAnswerScreen(item, button, state, viewModel::send, onDone, modifier)
}
