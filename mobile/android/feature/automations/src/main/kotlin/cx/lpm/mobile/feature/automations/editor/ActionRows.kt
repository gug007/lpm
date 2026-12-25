package cx.lpm.mobile.feature.automations.editor

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.ValueRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R

/**
 * The action an automation runs (iOS `AutomationActionRows`). An action belongs to one
 * project, so while there isn't one this asks for it first, and its actions take over
 * from there.
 */
@Composable
internal fun ActionRows(state: AutomationEditorUiState, onEdit: DraftEdit) {
    val field = state.action
    val action = state.draft.action
    val project = field.project
    val choices = field.choices
    when {
        project == null && !state.scopeEditable ->
            ValueRow(stringResource(R.string.editor_action), action)

        project == null -> ProjectPick(state, onEdit)

        choices == null -> {
            if (action.isNotEmpty()) ValueRow(stringResource(R.string.editor_action), action)
            FormNote(stringResource(R.string.editor_action_unreadable, project))
        }

        else -> ActionPick(project, choices, state, onEdit)
    }
}

@Composable
private fun ProjectPick(state: AutomationEditorUiState, onEdit: DraftEdit) {
    FormNote(
        if (state.action.shared) {
            stringResource(R.string.editor_action_shared, state.draft.action)
        } else {
            stringResource(R.string.editor_action_ask)
        }
    )
    val choose = stringResource(R.string.editor_action_choose_project)
    val labels = state.projects.associate { it.name to it.label }
    PickerRow(
        title = stringResource(R.string.editor_action_project),
        options = listOf("") + state.projects.map { it.name },
        selected = "",
        onSelect = { name ->
            if (name.isNotEmpty()) onEdit { it.copy(targets = listOf(name)) }
        },
        optionLabel = { labels[it] ?: choose }
    )
}

@Composable
private fun ActionPick(
    project: String,
    choices: List<EditorChoice>,
    state: AutomationEditorUiState,
    onEdit: DraftEdit
) {
    val missing = state.action.missing
    if (choices.isNotEmpty()) {
        val select = stringResource(R.string.editor_action_select)
        val labels = choices.associate { it.name to it.label }
        val picked = state.draft.action.takeIf { it in labels }.orEmpty()
        PickerRow(
            title = stringResource(R.string.editor_action),
            options = (if (picked.isEmpty()) listOf("") else emptyList()) + labels.keys,
            selected = picked,
            onSelect = { name -> if (name.isNotEmpty()) onEdit { it.copy(action = name) } },
            optionLabel = { labels[it] ?: select }
        )
    }
    if (missing != null) {
        val text = when {
            state.action.ranIt && choices.isEmpty() -> R.string.editor_action_gone_none
            state.action.ranIt -> R.string.editor_action_gone
            choices.isEmpty() -> R.string.editor_action_absent_none
            else -> R.string.editor_action_absent
        }
        FormNote(stringResource(text, project, missing), warns = true)
    } else if (choices.isEmpty()) {
        FormNote(stringResource(R.string.editor_action_none))
    }
}

/** A line of small print among a section's rows, orange when it says what's wrong. */
@Composable
internal fun FormNote(text: String, warns: Boolean = false) {
    ListRow {
        Text(
            text = text,
            style = LpmTheme.typography.footnote,
            color = if (warns) LpmTheme.colors.orange else LpmTheme.colors.secondaryLabel,
            modifier = Modifier.weight(1f)
        )
    }
}
