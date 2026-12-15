package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.AppAppearance
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PrLineNote
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.core.ui.diff.DiffCodeStyle
import cx.lpm.mobile.feature.projects.R

/**
 * A note on one line of a pull request (iOS `PrNoteSheet`): the line, then what you want
 * to say about it. Saved notes go with your review; an emptied one goes away.
 */
@Composable
internal fun PrNoteSheet(
    target: PrNoteTarget,
    existing: PrLineNote?,
    onSave: (PrLineNote) -> Unit,
    onDismiss: () -> Unit
) {
    var text by rememberSaveable(target.id) { mutableStateOf(existing?.body.orEmpty()) }
    val focus = remember { FocusRequester() }
    val haptics = LocalHapticFeedback.current
    PresentationScope {
        AppAppearance {
            val sheet = rememberModalSheetState()
            val save = { body: String ->
                onSave(PrLineNote(target.path, target.line, target.side, body))
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                sheet.dismiss(onDismiss)
            }
            ModalSheet(onDismissRequest = onDismiss, state = sheet) {
                PrSheetBar(
                    title = stringResource(
                        if (existing == null) R.string.pr_note_new else R.string.pr_note_edit
                    ),
                    leading = {
                        GlassCapsuleButton(
                            text = stringResource(R.string.cancel),
                            onClick = { sheet.dismiss(onDismiss) }
                        )
                    },
                    trailing = {
                        GlassCapsuleButton(
                            text = stringResource(R.string.save),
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
                    ListSection(
                        header = stringResource(
                            R.string.pr_note_where,
                            target.path.substringAfterLast('/'),
                            target.line
                        ),
                        headerStyle = ListHeaderStyle.Title
                    ) {
                        ListRow {
                            Text(
                                target.code,
                                style = DiffCodeStyle,
                                color = LpmTheme.colors.secondaryLabel,
                                maxLines = 4,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                    ListSection(footer = stringResource(R.string.pr_note_footer)) {
                        ListRow {
                            PlainTextField(
                                value = text,
                                onValueChange = { text = it },
                                placeholder = stringResource(R.string.pr_note_placeholder),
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
                                text = stringResource(R.string.pr_note_delete),
                                onClick = { save("") },
                                destructive = true
                            )
                        }
                    }
                }
            }
        }
    }
    LaunchedEffect(target.id) { focus.requestFocus() }
}
