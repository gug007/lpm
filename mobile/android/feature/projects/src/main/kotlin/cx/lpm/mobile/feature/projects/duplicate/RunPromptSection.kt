package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.TextFieldRow
import cx.lpm.mobile.feature.projects.R

/**
 * The prompt "Run in duplicates" is about to send, first in the Duplicate sheet and
 * there whatever the copies run, as the project itself runs it in the terminal it was
 * typed for (iOS `RunPromptSection`). [copiesPrompted] is false when the copies run no
 * agent to give it to, so only the project, [name], gets it. The [files] attached to it go
 * wherever it goes.
 */
@Composable
fun RunPromptSection(
    name: String,
    copies: Int,
    copiesPrompted: Boolean,
    files: Int,
    prompt: String,
    onPrompt: (String) -> Unit
) {
    val title = when {
        !copiesPrompted -> stringResource(R.string.duplicate_prompt_for_one, name)
        copies == 1 -> stringResource(R.string.duplicate_prompt_for_both)
        else -> pluralStringResource(R.plurals.duplicate_prompt_for_all, copies + 1, copies + 1)
    }
    val who = when {
        !copiesPrompted -> stringResource(R.string.duplicate_prompt_note_one, name)
        copies == 1 -> stringResource(R.string.duplicate_prompt_note_both, name)
        else -> stringResource(R.string.duplicate_prompt_note_all, name)
    }
    val note = when {
        prompt.isBlank() -> stringResource(R.string.duplicate_prompt_blank)
        files == 0 -> who
        else -> "$who ${pluralStringResource(R.plurals.duplicate_prompt_files, files, files)}"
    }
    ListSection(header = title, headerStyle = ListHeaderStyle.Title, footer = note) {
        TextFieldRow(
            value = prompt,
            onValueChange = onPrompt,
            placeholder = stringResource(R.string.duplicate_prompt),
            maxLines = 4
        )
    }
}
