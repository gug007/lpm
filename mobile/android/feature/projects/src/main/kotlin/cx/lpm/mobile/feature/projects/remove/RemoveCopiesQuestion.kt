package cx.lpm.mobile.feature.projects.remove

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.PresentationScope

/**
 * A copy's Git review over the question, closed back to it (`:feature:git`). `onLeave`
 * takes both away, for something opened from it.
 */
typealias ReviewChangesSlot = @Composable (
    session: SessionKey,
    project: String,
    onDismiss: () -> Unit,
    onLeave: () -> Unit
) -> Unit

/**
 * Asks before [copies] are removed, in a sheet that names the work only they have.
 * [merged]: their pull requests have merged.
 */
@Composable
fun RemoveCopiesQuestion(
    session: SessionKey,
    copies: List<String>,
    onDismiss: () -> Unit,
    reviewChanges: ReviewChangesSlot,
    merged: Boolean = false,
    onRemove: () -> Unit = {}
) = PresentationScope {
    val viewModel = hiltViewModel<RemoveCopiesViewModel, RemoveCopiesViewModel.Factory>(
        creationCallback = { it.create(session, copies, merged) }
    )
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var reviewing by rememberSaveable { mutableStateOf(false) }
    val haptics = LocalHapticFeedback.current
    if (state.copies.isEmpty()) {
        val dismiss by rememberUpdatedState(onDismiss)
        LaunchedEffect(Unit) { dismiss() }
        return@PresentationScope
    }
    RemoveCopiesSheet(
        state = state,
        onToggle = viewModel::toggle,
        onKeepBranch = viewModel::keepBranch,
        onReview = { reviewing = true },
        onConfirm = { haptics.performHapticFeedback(HapticFeedbackType.Reject) },
        onRemove = {
            viewModel.remove()
            onDismiss()
            onRemove()
        },
        onDismiss = onDismiss
    )
    if (reviewing) {
        reviewChanges(session, copies.first(), { reviewing = false }, onDismiss)
    }
}
