package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.component.TextFieldRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.projects.R

/** What the new copies' agents are asked: one task for all, or one for each copy. */
@Composable
internal fun CopyTaskFields(
    options: DuplicateOptions,
    offersEach: Boolean,
    onChange: (DuplicateOptions) -> Unit
) {
    if (offersEach) {
        SegmentedControl(
            options = listOf(
                stringResource(R.string.duplicate_task_same),
                stringResource(R.string.duplicate_task_each)
            ),
            selectedIndex = if (options.promptEach) 1 else 0,
            onSelect = { onChange(options.withPromptEach(it == 1)) },
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp)
        )
    }
    if (!offersEach || !options.promptEach) {
        TextFieldRow(
            value = options.prompt,
            onValueChange = { onChange(options.copy(prompt = it)) },
            placeholder = stringResource(R.string.duplicate_prompt),
            maxLines = 4
        )
        return
    }
    options.prompts.forEachIndexed { i, prompt ->
        val label = options.labels.getOrElse(i) { "" }.trimmingWhitespace()
        ListRow {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    label.ifEmpty { stringResource(R.string.duplicate_copy_number, i + 1) },
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.secondaryLabel
                )
                PlainTextField(
                    value = prompt,
                    onValueChange = { onChange(options.withPrompt(i, it)) },
                    placeholder = stringResource(R.string.duplicate_task_for_copy, i + 1),
                    modifier = Modifier.fillMaxWidth(),
                    maxLines = 4
                )
            }
        }
    }
}
