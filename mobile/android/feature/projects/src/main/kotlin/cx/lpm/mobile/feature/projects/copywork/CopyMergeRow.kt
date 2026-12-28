package cx.lpm.mobile.feature.projects.copywork

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.detail.GitRowIcon
import cx.lpm.mobile.feature.projects.detail.GitRowText
import cx.lpm.mobile.feature.projects.detail.GitSectionRow

/** "Merge into storefront · 2 commits", in the Git section of a copy. */
@Composable
internal fun CopyMergeRow(state: CopyWorkUiState, onLook: () -> Unit, onOpen: () -> Unit) {
    val look by rememberUpdatedState(onLook)
    LaunchedEffect(state.mergeKey, state.ready) {
        if (state.mergeKey != null && state.ready) look()
    }
    val merge = state.merge ?: return
    GitSectionRow(
        title = stringResource(R.string.copy_merge_title, state.originalLabel),
        onOpen = onOpen,
        leading = { GitRowIcon(DesignR.drawable.ic_reply) },
        enabled = merge.commits > 0 && !state.merging
    ) {
        GitRowText(if (state.merging) stringResource(R.string.copy_merge_running) else merge.note)
    }
}
