package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.AsksToSave
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.component.SaveGuard
import cx.lpm.mobile.core.designsystem.component.UnsavedEdit
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.component.rememberSaveGuard
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpDraft
import cx.lpm.mobile.core.model.McpGroup
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.feature.commands.R

/**
 * One MCP server's edit screen in a sheet (iOS `McpServerFormScreen`, the desktop's
 * McpServerForm): its name, how it's started or reached, its environment or headers,
 * where it's kept and which agents get it. Save writes it into each agent's own file.
 */
@Composable
internal fun McpServerFormSheet(
    project: String,
    session: SessionKey,
    editing: McpEditing,
    onDismiss: () -> Unit
) {
    PresentationScope {
        val sheet = rememberModalSheetState()
        val viewModel = hiltViewModel<McpServerFormViewModel, McpServerFormViewModel.Factory>(
            creationCallback = { it.create(project, session, editing) }
        )
        val state by viewModel.uiState.collectAsStateWithLifecycle()
        val dismiss by rememberUpdatedState(onDismiss)
        val guard = rememberSaveGuard()
        LaunchedEffect(state.closed) { if (state.closed) sheet.dismiss { dismiss() } }
        ModalSheet(
            onDismissRequest = onDismiss,
            state = sheet,
            dismissible = guard.free,
            onDismissAttempt = guard::leave
        ) {
            McpServerForm(state, viewModel, guard)
        }
    }
}

@Composable
private fun McpServerForm(
    state: McpFormUiState,
    viewModel: McpServerFormViewModel,
    guard: SaveGuard
) {
    var confirm by remember { mutableStateOf<McpConfirm?>(null) }
    // The save being asked about closes the form once it worked.
    var leaving by remember { mutableStateOf(false) }
    val resources = LocalResources.current
    val savedText = { d: McpDraft ->
        val input = d.input
        when (input.group) {
            McpGroup.Project -> resources.getString(R.string.mcp_saved_project, input.name)
            McpGroup.Global -> resources.getString(R.string.mcp_saved_global, input.name)
        }
    }
    val draft = state.draft
    val save = { then: Boolean ->
        val secrets = draft?.committedSecrets.orEmpty()
        leaving = then
        when {
            draft == null -> Unit
            secrets.isEmpty() -> viewModel.write(savedText(draft), leaving = then)
            else -> confirm = McpConfirm.Secret(secrets)
        }
    }
    AsksToSave(
        guard = guard,
        edit = draft?.takeIf { it.isDirty }?.let { d ->
            UnsavedEdit(
                name = d.original?.name,
                noun = stringResource(R.string.mcp_server_noun),
                blocked = d.issue(state.list)?.let { issueText(it.text) }
            )
        },
        saving = state.saving,
        onSave = { save(true) },
        onClose = viewModel::close
    )
    Column(
        Modifier
            .fillMaxSize()
            .imePadding()
    ) {
        LpmTopBar(
            title = draft?.let {
                it.original?.name ?: stringResource(R.string.mcp_form_new_title)
            }.orEmpty(),
            modifier = Modifier.padding(top = 16.dp),
            windowInsets = WindowInsets(0),
            leading = {
                GlassCapsuleButton(
                    text = stringResource(R.string.cancel),
                    onClick = guard::leave,
                    enabled = !state.saving
                )
            },
            trailing = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_content_paste),
                    contentDescription = stringResource(R.string.mcp_paste_json),
                    onClick = { viewModel.setPasting(!state.pasting) },
                    enabled = draft != null
                )
            }
        )
        McpToastHost(state.toast, viewModel::dismissToast, Modifier.weight(1f)) {
            if (draft == null) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    ActivityIndicator()
                }
            } else {
                McpNoSuggestions {
                    McpServerFormFields(
                        draft = draft,
                        list = state.list,
                        pasting = state.pasting,
                        onEdit = viewModel::edit,
                        onPasting = viewModel::setPasting
                    )
                }
            }
        }
        if (draft != null) {
            Footer(
                draft = draft,
                state = state,
                onRemove = {
                    val key = draft.original?.key
                    state.list?.servers?.firstOrNull { it.key == key }?.let {
                        confirm = McpConfirm.Remove(it)
                    }
                },
                onSave = { save(false) }
            )
        }
    }
    McpConfirmAlert(
        confirm = confirm,
        onConfirm = { c ->
            when (c) {
                is McpConfirm.Remove -> viewModel.remove(
                    c.row,
                    resources.getString(R.string.mcp_removed, c.row.name)
                )

                is McpConfirm.Secret -> state.draft?.let {
                    viewModel.write(savedText(it), leaving)
                }
            }
        },
        onDismiss = { confirm = null }
    )
}

/** Where a save writes, "Unsaved", Remove and Save. */
@Composable
private fun Footer(
    draft: McpDraft,
    state: McpFormUiState,
    onRemove: () -> Unit,
    onSave: () -> Unit
) {
    val colors = LpmTheme.colors
    val dirty = draft.isDirty
    val canSave = (dirty || draft.missingAccounts(state.list)) &&
        draft.issue(state.list) == null && !state.saving
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(colors.secondarySystemGroupedBackground)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = savedInText(draft.savedIn),
            style = LpmTheme.typography.caption2.copy(fontFamily = FontFamily.Monospace),
            color = colors.secondaryLabel,
            maxLines = 1,
            overflow = TextOverflow.MiddleEllipsis,
            modifier = Modifier.weight(1f)
        )
        if (dirty) {
            Text(
                text = stringResource(R.string.mcp_unsaved),
                style = LpmTheme.typography.caption2,
                color = colors.secondaryLabel
            )
        }
        if (draft.original != null) {
            PlainIconButton(
                icon = painterResource(DesignR.drawable.ic_delete),
                contentDescription = stringResource(R.string.mcp_remove_server),
                onClick = onRemove,
                tint = colors.secondaryLabel,
                iconSize = 18.dp,
                frame = 32.dp
            )
        }
        CapsuleButton(
            text = stringResource(if (state.saving) R.string.mcp_saving else R.string.mcp_save),
            onClick = onSave,
            enabled = canSave,
            prominent = true,
            textStyle = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold)
        )
    }
}
