package cx.lpm.mobile.feature.projects.remove

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.feature.projects.R

/**
 * What goes with the copies about to be removed. Remove waits until the Mac has looked,
 * and each of several copies can be left out.
 */
@Composable
internal fun RemoveCopiesSheet(
    state: RemoveCopiesUiState,
    onToggle: (Project) -> Unit,
    onKeepBranch: (Boolean) -> Unit,
    onReview: () -> Unit,
    onConfirm: () -> Unit,
    onRemove: () -> Unit,
    onDismiss: () -> Unit
) {
    val sheet = rememberModalSheetState(medium = true)
    val going = state.ticked
    val ticked = going.size
    val title = maxOf(1, ticked)
    ModalSheet(onDismissRequest = onDismiss, state = sheet) {
        LpmTopBar(
            title = pluralStringResource(R.plurals.remove_title, title, title),
            modifier = Modifier.padding(top = 16.dp),
            windowInsets = WindowInsets(0),
            leading = {
                GlassCapsuleButton(
                    text = stringResource(R.string.cancel),
                    onClick = { sheet.dismiss(onDismiss) }
                )
            },
            trailing = {
                GlassCapsuleButton(
                    text = if (ticked > 1) {
                        stringResource(R.string.project_remove_several, ticked)
                    } else {
                        stringResource(R.string.row_remove)
                    },
                    onClick = {
                        onConfirm()
                        sheet.dismiss(onRemove)
                    },
                    enabled = state.canRemove,
                    textStyle = LpmTheme.typography.headline,
                    color = LpmTheme.colors.red
                )
            }
        )
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(top = 16.dp, bottom = 20.dp)
        ) {
            val lone = state.copies.singleOrNull()
            if (lone == null) {
                RemoveSeveralSection(state.copies, going, onToggle)
            } else {
                RemoveCopySections(lone, onReview)
                lone.branch?.let { only ->
                    KeepBranchSection(only, lone.original, lone.keepsBranch, onKeepBranch)
                }
            }
        }
    }
}
