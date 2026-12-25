package cx.lpm.mobile.feature.automations.editor

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.feature.automations.R

/**
 * What the agent may do, and the way out when the one picked can't be held to it (iOS
 * `AutomationAccessRows`): [ignoredBy] would run read only with full access anyway.
 */
@Composable
internal fun AccessRows(readOnly: Boolean, ignoredBy: String?, onEdit: DraftEdit) {
    val full = stringResource(R.string.editor_access_full)
    val read = stringResource(R.string.editor_access_read)
    PickerRow(
        title = stringResource(R.string.editor_access),
        options = listOf(false, true),
        selected = readOnly,
        onSelect = { picked -> onEdit { it.copy(readOnly = picked) } },
        optionLabel = { if (it) read else full }
    )
    if (ignoredBy != null) {
        FormNote(
            stringResource(R.string.editor_access_ignored, agentLabel(ignoredBy)),
            warns = true
        )
        ButtonRow(
            text = stringResource(R.string.editor_use_full_access),
            onClick = { onEdit { it.copy(readOnly = false) } }
        )
    }
}
