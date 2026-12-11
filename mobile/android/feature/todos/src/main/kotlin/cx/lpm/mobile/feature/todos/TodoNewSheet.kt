package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.SheetScaffold
import cx.lpm.mobile.core.designsystem.component.TextFieldRow
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import java.time.LocalDate

/** A new to-do (iOS `TodoNewSheet`): what to do, the project it's for, and the day it waits for. */
@Composable
internal fun TodoNewSheet(
    state: TodosUiState,
    project: String,
    today: LocalDate,
    onSave: (project: String, text: String, nextOn: String) -> Unit,
    onDismiss: () -> Unit
) {
    val sheet = rememberModalSheetState()
    val close: () -> Unit = { sheet.dismiss(onDismiss) }
    var text by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf(project) }
    var nextOn by remember { mutableStateOf("") }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    val names = listOf("") + state.projectTitles.keys
    ModalSheet(onDismissRequest = onDismiss, state = sheet) {
        SheetScaffold(
            title = stringResource(R.string.todos_new),
            onDone = {
                onSave(picked, text, nextOn)
                close()
            },
            doneLabel = stringResource(R.string.todo_new_save),
            doneEnabled = text.isNotBlank(),
            leading = {
                LinkButton(text = stringResource(R.string.todo_new_cancel), onClick = close)
            }
        ) {
            ListSection {
                TextFieldRow(
                    value = text,
                    onValueChange = { text = it },
                    placeholder = stringResource(R.string.todo_new_hint),
                    fieldModifier = Modifier.focusRequester(focus),
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.Sentences
                    ),
                    maxLines = 10,
                    minLines = 3
                )
            }
            ListSection {
                PickerRow(
                    title = stringResource(R.string.todo_new_project),
                    options = names,
                    selected = picked,
                    onSelect = { picked = it },
                    optionLabel = {
                        state.projectTitle(it)
                    }
                )
                if (state.takesDay) TodoNextOnRow(nextOn, today, onPick = { nextOn = it })
            }
        }
    }
}
