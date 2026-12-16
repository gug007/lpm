package cx.lpm.mobile.core.ui.diff

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.R

/** What a note is called and where it goes. */
@Immutable
data class LineNoteWording(
    val new: String,
    val edit: String,
    val delete: String,
    val footer: String
)

/**
 * The sheet a note on one line of a diff is written in (iOS `LineNoteForm`): the line,
 * then what you want to say about it. [onSave] gets the words, and no words to take the
 * note away. [existing] is what it says so far, null for a new one.
 */
@Composable
fun LineNoteSheet(
    id: String,
    place: String,
    code: String,
    existing: String?,
    wording: LineNoteWording,
    onSave: (String) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    var text by rememberSaveable(id) { mutableStateOf(existing.orEmpty()) }
    val focus = remember { FocusRequester() }
    val haptics = LocalHapticFeedback.current
    val sheet = rememberModalSheetState()
    val save = { words: String ->
        onSave(words)
        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
        sheet.dismiss(onDismiss)
    }
    ModalSheet(onDismissRequest = onDismiss, modifier = modifier, state = sheet) {
        LpmTopBar(
            title = if (existing == null) wording.new else wording.edit,
            modifier = Modifier.padding(top = 16.dp),
            windowInsets = WindowInsets(0),
            leading = {
                GlassCapsuleButton(
                    text = stringResource(R.string.line_note_cancel),
                    onClick = { sheet.dismiss(onDismiss) }
                )
            },
            trailing = {
                GlassCapsuleButton(
                    text = stringResource(R.string.line_note_save),
                    onClick = { save(text) },
                    enabled = text.isNotBlank(),
                    textStyle = LpmTheme.typography.headline
                )
            }
        )
        Column(
            Modifier
                .fillMaxWidth()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(top = ListDefaults.ContentTopPadding, bottom = 24.dp)
        ) {
            ListSection(header = place, headerStyle = ListHeaderStyle.Title) {
                ListRow {
                    Text(
                        code,
                        style = DiffCodeStyle,
                        color = LpmTheme.colors.secondaryLabel,
                        maxLines = 4,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
            ListSection(footer = wording.footer) {
                ListRow {
                    PlainTextField(
                        value = text,
                        onValueChange = { text = it },
                        placeholder = stringResource(R.string.line_note_placeholder),
                        modifier = Modifier
                            .weight(1f)
                            .focusRequester(focus),
                        minLines = 4,
                        maxLines = 12
                    )
                }
            }
            if (existing != null) {
                ListSection {
                    ButtonRow(
                        text = wording.delete,
                        onClick = { save("") },
                        destructive = true
                    )
                }
            }
        }
    }
    LaunchedEffect(id) { focus.requestFocus() }
}
