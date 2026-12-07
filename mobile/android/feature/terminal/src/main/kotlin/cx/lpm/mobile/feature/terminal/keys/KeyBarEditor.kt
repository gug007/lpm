package cx.lpm.mobile.feature.terminal.keys

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.AlertTextField
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.SheetScaffold
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.KeyBarKey
import cx.lpm.mobile.core.model.KeyBarKind
import cx.lpm.mobile.feature.terminal.R

/**
 * Edit Keys: which keys the terminal's key bar shows and in what order, commands of
 * the reader's own, and the replies a chat's bar offers. Kept on the phone for every
 * terminal. Settings pushes it as a page; the key bar opens [KeyBarEditorSheet].
 * Place inside a scrolling column.
 */
@Composable
fun KeyBarEditor(modifier: Modifier = Modifier, viewModel: KeyBarViewModel = hiltViewModel()) {
    val setup by viewModel.uiState.collectAsStateWithLifecycle()
    var addingCommand by remember { mutableStateOf(false) }
    var addingReply by remember { mutableStateOf(false) }
    Column(modifier) {
        ListSection(
            header = stringResource(R.string.keys_terminal),
            headerStyle = ListHeaderStyle.Title,
            footer = stringResource(R.string.keys_terminal_footer)
        ) {
            setup.keys.forEachIndexed { index, key ->
                KeyBarEditorRow(
                    index = index,
                    spoken = key.spoken(),
                    onRemove = { viewModel.removeKey(index) },
                    onMove = viewModel::moveKey,
                    trailing = { DetailText(key.detail()) }
                ) {
                    KeyBarCapPreview(key)
                }
            }
            AddKeyRow(setup.keys, onAdd = viewModel::add, onCommand = { addingCommand = true })
        }
        ListSection(
            header = stringResource(R.string.keys_replies),
            headerStyle = ListHeaderStyle.Title,
            footer = stringResource(R.string.keys_replies_footer)
        ) {
            setup.replies.forEachIndexed { index, reply ->
                KeyBarEditorRow(
                    index = index,
                    spoken = reply,
                    onRemove = { viewModel.removeReply(index) },
                    onMove = viewModel::moveReply
                ) {
                    Text(
                        reply,
                        style = LpmTheme.typography.body,
                        color = LpmTheme.colors.label,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            AddRow(stringResource(R.string.keys_add_reply)) { addingReply = true }
        }
        ListSection {
            ButtonRow(
                text = stringResource(R.string.keys_reset),
                onClick = viewModel::reset,
                enabled = setup.edited
            )
        }
    }
    if (addingCommand) {
        AddCommandAlert(onAdd = viewModel::add, onDismiss = { addingCommand = false })
    }
    if (addingReply) {
        AddReplyAlert(onAdd = viewModel::addReply, onDismiss = { addingReply = false })
    }
}

/** Edit Keys over the terminal, from holding a key on its bar. */
@Composable
fun KeyBarEditorSheet(onDismiss: () -> Unit, modifier: Modifier = Modifier) {
    val sheet = rememberModalSheetState()
    ModalSheet(onDismissRequest = onDismiss, modifier = modifier, state = sheet) {
        SheetScaffold(
            title = stringResource(R.string.keys_title),
            onDone = { sheet.dismiss(onDismiss) },
            doneLabel = stringResource(R.string.keys_done)
        ) {
            KeyBarEditor(
                Modifier
                    .verticalScroll(rememberScrollState())
                    .padding(top = ListDefaults.ContentTopPadding, bottom = 24.dp)
            )
        }
    }
}

/** The bar's own keys it doesn't show yet, and a command of the reader's. */
@Composable
private fun AddKeyRow(keys: List<KeyBarKey>, onAdd: (KeyBarKey) -> Unit, onCommand: () -> Unit) {
    val missing = KeyBarKind.builtIn.filter { kind -> keys.none { it.kind == kind } }
    var menu by remember { mutableStateOf(false) }
    Box {
        AddRow(stringResource(R.string.keys_add_key)) { menu = true }
        ContextMenu(expanded = menu, onDismissRequest = { menu = false }) {
            missing.forEach { kind ->
                ContextMenuItem(title = kind.spoken(), onClick = { onAdd(KeyBarKey.builtIn(kind)) })
            }
            if (missing.isNotEmpty()) ContextMenuDivider()
            ContextMenuItem(title = stringResource(R.string.keys_command_menu), onClick = onCommand)
        }
    }
}

@Composable
private fun AddRow(text: String, onClick: () -> Unit) {
    val tint = LpmTheme.colors.tint
    ListRow(
        onClick = onClick,
        leading = {
            Icon(
                painterResource(DesignR.drawable.ic_add_circle),
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(24.dp)
            )
        }
    ) {
        Text(text, style = LpmTheme.typography.body, color = tint)
    }
}

@Composable
private fun DetailText(text: String) {
    Text(
        text,
        style = LpmTheme.typography.body,
        color = LpmTheme.colors.secondaryLabel,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
    )
}

@Composable
private fun AddCommandAlert(onAdd: (KeyBarKey) -> Unit, onDismiss: () -> Unit) {
    var text by remember { mutableStateOf("") }
    var label by remember { mutableStateOf("") }
    val add = {
        if (text.isNotBlank()) onAdd(KeyBarKey.command(text.trim(), label.trim()))
    }
    val submit = {
        add()
        onDismiss()
    }
    LpmAlert(
        title = stringResource(R.string.keys_add_command),
        message = stringResource(R.string.keys_add_command_message),
        onDismissRequest = onDismiss,
        textField = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                AlertTextField(
                    value = text,
                    onValueChange = { text = it },
                    placeholder = stringResource(R.string.keys_command),
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.None,
                        autoCorrectEnabled = false,
                        imeAction = ImeAction.Next
                    )
                )
                AlertTextField(
                    value = label,
                    onValueChange = { label = it },
                    placeholder = stringResource(R.string.keys_label),
                    focused = false,
                    onSubmit = submit
                )
            }
        },
        buttons = listOf(
            AlertButton(stringResource(R.string.keys_cancel), AlertRole.Cancel),
            AlertButton(stringResource(R.string.keys_add), onClick = add)
        )
    )
}

@Composable
private fun AddReplyAlert(onAdd: (String) -> Unit, onDismiss: () -> Unit) {
    var text by remember { mutableStateOf("") }
    LpmAlert(
        title = stringResource(R.string.keys_add_reply_title),
        onDismissRequest = onDismiss,
        textField = {
            AlertTextField(
                value = text,
                onValueChange = { text = it },
                placeholder = stringResource(R.string.keys_reply),
                onSubmit = {
                    onAdd(text)
                    onDismiss()
                }
            )
        },
        buttons = listOf(
            AlertButton(stringResource(R.string.keys_cancel), AlertRole.Cancel),
            AlertButton(stringResource(R.string.keys_add)) { onAdd(text) }
        )
    )
}
