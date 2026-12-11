package cx.lpm.mobile.feature.projects.startcheck

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.rememberUpdatedState
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import cx.lpm.mobile.core.data.startcheck.StartCheckState
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.FilePreviewKey
import kotlinx.coroutines.delay

private const val WORKING_CHECK_MS = 2_000L
private const val IDLE_CHECK_MS = 5_000L

/**
 * Puts the start that waits on something missing on screen, over whichever screen Start
 * was tapped on (iOS `StartCheckSheets`). [onOpenFile] shows a file a fix made, to fill in.
 */
@Composable
fun StartCheckSheetRoute(
    session: SessionKey = SessionKey.Live,
    onOpenFile: (FilePreviewKey) -> Unit
) {
    val viewModel = hiltViewModel<StartCheckViewModel, StartCheckViewModel.Factory>(
        key = "start-check-$session"
    ) { it.create(session) }
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val openFile by rememberUpdatedState(onOpenFile)
    state.opened?.let { made ->
        LaunchedEffect(made) {
            viewModel.madeFileShown()
            openFile(FilePreviewKey(made.project, listOf(made.path), session = session))
        }
    }
    val held = state.held ?: return
    StillMissing(state, viewModel::recheck)
    key(held.project) {
        StartCheckSheet(
            held = held,
            state = state,
            onFix = viewModel::fix,
            onCheckAgain = viewModel::checkAgain,
            onStart = viewModel::start,
            onDismiss = viewModel::dismiss
        )
    }
}

/** Keeps asking while the sheet is in sight, so what gets sorted out leaves it by itself. */
@Composable
private fun StillMissing(state: StartCheckState, recheck: () -> Unit) {
    val held = state.held ?: return
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val working = held.items.any { it.started }
    if (held.ready) return
    val ask by rememberUpdatedState(recheck)
    LaunchedEffect(lifecycle, working) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                delay(if (working) WORKING_CHECK_MS else IDLE_CHECK_MS)
                ask()
            }
        }
    }
}
