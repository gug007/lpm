package cx.lpm.mobile.wear.answer

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.ui.PlayFeedback

/** A notification's answer wired to the phone; a button that takes words opens its own screen. */
@Composable
fun AnswerRoute(
    item: WatchItem,
    onWrite: (WatchButton) -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: AnswerViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val glance by viewModel.glance.collectAsStateWithLifecycle()
    PlayFeedback(state.feedback)
    AnswerScreen(
        item = item,
        state = state,
        changed = glance?.asksAnother(item) == true,
        onPress = { if (it.written) onWrite(it) else viewModel.press(item, it) },
        onDone = onDone,
        modifier = modifier
    )
}
