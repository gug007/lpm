package cx.lpm.mobile.feature.projects.detail

import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ListSectionSpacing
import cx.lpm.mobile.feature.projects.list.QueuedActionLine

/** Starts, stops and runs waiting for the Mac, one row each. */
@Composable
internal fun QueuedSection(state: ProjectDetailUiState, actions: ProjectDetailActions) {
    if (state.queued.isEmpty()) return
    ListSection(spacing = ListSectionSpacing.Compact) {
        state.queued.forEach { action ->
            key(action.id) {
                ListRow {
                    QueuedActionLine(
                        action = action,
                        onCancel = { actions.cancelQueued(action.id) },
                        onRetry = { actions.retryQueued(action.id) }
                    )
                }
            }
        }
    }
}
