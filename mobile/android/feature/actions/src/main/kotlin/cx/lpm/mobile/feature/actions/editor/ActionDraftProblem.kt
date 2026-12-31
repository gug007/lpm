package cx.lpm.mobile.feature.actions.editor

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.ActionInputsYaml
import cx.lpm.mobile.feature.actions.R

/** Why the action can't be saved yet, in words; null when it can. */
@Composable
internal fun ActionDraft.problemText(otherKeys: List<String>): String? =
    when (validationError(otherKeys)) {
        null -> null
        ActionDraftError.NoName -> stringResource(R.string.actions_editor_no_name)
        ActionDraftError.Colon -> stringResource(R.string.actions_editor_colon)
        ActionDraftError.NameTaken -> stringResource(R.string.actions_editor_name_taken)
        ActionDraftError.NoCommand -> stringResource(R.string.actions_editor_no_command)
        ActionDraftError.Inputs -> ActionInputsYaml.problem(inputs)?.let { problemText(it) }
        ActionDraftError.NoMenuItem -> stringResource(R.string.actions_editor_no_item)
        ActionDraftError.ItemCommand -> children.first { it.lacksCommand }.missingCommand()
    }
