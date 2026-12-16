package cx.lpm.mobile.wear.needsyou

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.ui.rememberNow

/** The list wired to the phone: fetched again each time the app comes back on screen. */
@Composable
fun NeedsYouRoute(
    onOpen: (WatchItem) -> Unit,
    onWorking: () -> Unit,
    onTalk: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: NeedsYouViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    LifecycleResumeEffect(viewModel) {
        viewModel.refresh()
        onPauseOrDispose {}
    }
    NeedsYouScreen(state, rememberNow(), onOpen, onWorking, onTalk, modifier)
}
