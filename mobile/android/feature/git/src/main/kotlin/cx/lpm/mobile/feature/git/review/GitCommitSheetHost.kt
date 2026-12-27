package cx.lpm.mobile.feature.git.review

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.designsystem.component.LocalConfirmRisky
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.feature.git.GitSlots

/**
 * The commit sheet over a screen other than Changes, which has its own (iOS
 * `GitCommitSheetHost`): it comes back with its panel when a hook stops a commit after it
 * closed, and says what failed meanwhile. The message and the files left out are the ones
 * Changes shows.
 */
@Composable
internal fun GitCommitSheetHost(
    key: GitReviewKey,
    shown: Boolean,
    onShow: (Boolean) -> Unit,
    slots: GitSlots,
    onNavigate: (NavKey) -> Unit,
    onSpawnedTerminal: (TerminalInfo) -> Unit,
    viewModel: GitReviewViewModel = hiltViewModel<GitReviewViewModel, GitReviewViewModel.Factory>(
        creationCallback = { it.create(key) }
    )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val limitContext by viewModel.aiLimitContext.collectAsStateWithLifecycle()
    val haptics = LocalHapticFeedback.current
    val show by rememberUpdatedState(onShow)
    LaunchedEffect(state.hook) {
        if (state.hook == null) return@LaunchedEffect
        haptics.performHapticFeedback(HapticFeedbackType.Reject)
        show(true)
    }
    LaunchedEffect(state.opError) {
        if (state.opError != null) haptics.performHapticFeedback(HapticFeedbackType.Reject)
    }
    LaunchedEffect(shown) {
        if (!shown) return@LaunchedEffect
        viewModel.loadMissingDiffs()
        viewModel.commitOpened()
    }
    if (shown) {
        ReviewCommitSheet(
            key = key,
            state = state,
            parts = viewModel.commitSheetParts(key, LocalConfirmRisky.current, onNavigate),
            limitContext = limitContext,
            slots = slots,
            onSpawnedTerminal = onSpawnedTerminal,
            onDismiss = { onShow(false) }
        )
    }
    state.opError?.let {
        GitOpErrorAlert(
            error = it,
            onPushAgain = viewModel::pushAgain,
            onUndoPull = viewModel.undoPull,
            onDismiss = viewModel::dismissOpError
        )
    }
}
