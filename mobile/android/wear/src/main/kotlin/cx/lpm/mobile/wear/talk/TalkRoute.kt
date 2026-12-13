package cx.lpm.mobile.wear.talk

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.watch.WatchOption
import cx.lpm.mobile.core.watch.WatchPick
import cx.lpm.mobile.wear.ui.PlayFeedback

/**
 * Talk wired to the phone. A choice made on the pick screen comes back as `picked`;
 * once the plan runs, back to the list.
 */
@Composable
fun TalkRoute(
    picked: WatchOption?,
    onPick: (WatchPick) -> Unit,
    onClearPick: () -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: TalkViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val consumed by rememberUpdatedState(onClearPick)
    val done by rememberUpdatedState(onDone)
    PlayFeedback(state.feedback)
    LaunchedEffect(picked) {
        val option = picked ?: return@LaunchedEffect
        viewModel.choose(option)
        consumed()
    }
    LaunchedEffect(state.ran) {
        if (state.ran) done()
    }
    TalkScreen(
        state = state,
        actions = TalkActions(
            makePlan = viewModel::makePlan,
            pick = { state.plan?.pick?.let(onPick) },
            run = viewModel::run,
            sayItDifferently = viewModel::sayItDifferently,
            done = done
        ),
        modifier = modifier
    )
}
