package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpDraft
import cx.lpm.mobile.core.model.McpField
import cx.lpm.mobile.core.model.McpIssue
import cx.lpm.mobile.core.model.McpServerList
import cx.lpm.mobile.core.model.McpTransport
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.commands.R

private val Spaces = Regex("\\s+")

/**
 * The fields of an MCP server's edit screen (iOS `McpServerFormFields`). What's wrong
 * shows once something changed, one thing at a time, in the order the desktop checks.
 */
@Composable
internal fun McpServerFormFields(
    draft: McpDraft,
    list: McpServerList?,
    pasting: Boolean,
    onEdit: ((McpDraft) -> McpDraft) -> Unit,
    onPasting: (Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val shown = if (draft.isDirty || draft.missingAccounts(list)) draft.issue(list) else null
    val nameFocus = remember { FocusRequester() }
    LaunchedEffect(Unit) { if (draft.isNew) runCatching { nameFocus.requestFocus() } }
    Column(
        modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(top = ListDefaults.ContentTopPadding - 12.dp, bottom = 16.dp)
    ) {
        noteText(draft, list)?.let { WarningSection(it) }
        if (pasting) {
            McpPasteBox(
                onUse = { server ->
                    onPasting(false)
                    onEdit { it.withPasted(server) }
                },
                onClose = { onPasting(false) }
            )
        }
        NameSection(draft, shown, nameFocus, onEdit)
        if (draft.transport == McpTransport.Stdio) {
            McpFormSection(stringResource(R.string.mcp_command), shown?.field == McpField.Command) {
                McpTextRow(
                    value = draft.command,
                    onChange = { next -> onEdit { it.withCommand(next) } },
                    placeholder = stringResource(R.string.mcp_command_placeholder),
                    label = stringResource(R.string.mcp_command)
                )
            }
            McpFormSection(stringResource(R.string.mcp_args), invalid = false) {
                McpTextRow(
                    value = draft.args,
                    onChange = { next -> onEdit { it.copy(args = next) } },
                    placeholder = "",
                    label = stringResource(R.string.mcp_args),
                    minLines = 2,
                    maxLines = 6
                )
            }
            McpEntryRows(
                label = stringResource(R.string.mcp_environment),
                header = false,
                entries = draft.env,
                invalid = shown?.field == McpField.Env,
                onChange = { next -> onEdit { it.copy(env = next) } }
            )
        } else {
            McpFormSection(stringResource(R.string.mcp_url), shown?.field == McpField.Url) {
                McpTextRow(
                    value = draft.url,
                    onChange = { next -> onEdit { it.copy(url = next.trimmingWhitespace()) } },
                    placeholder = stringResource(R.string.mcp_url_placeholder),
                    label = stringResource(R.string.mcp_url),
                    keyboard = KeyboardType.Uri
                )
            }
            McpEntryRows(
                label = stringResource(R.string.mcp_headers),
                header = true,
                entries = draft.headers,
                invalid = shown?.field == McpField.Headers,
                onChange = { next -> onEdit { it.copy(headers = next) } }
            )
        }
        McpPlaceSection(draft, hasProject = list?.hasProject == true, onEdit = onEdit)
        McpAgentsSection(draft, invalid = shown?.field == McpField.Agents, onEdit = onEdit)
        shown?.let { WarningSection(issueText(it.text)) }
    }
}

@Composable
private fun NameSection(
    draft: McpDraft,
    shown: McpIssue?,
    focus: FocusRequester,
    onEdit: ((McpDraft) -> McpDraft) -> Unit
) {
    McpFormSection(stringResource(R.string.mcp_name), shown?.field == McpField.Name) {
        McpTextRow(
            value = draft.name,
            onChange = { next -> onEdit { it.copy(name = next.replace(Spaces, "-")) } },
            placeholder = stringResource(R.string.mcp_name_placeholder),
            label = stringResource(R.string.mcp_name),
            modifier = Modifier.focusRequester(focus)
        )
        val transports = McpTransport.entries
        val describe = stringResource(R.string.mcp_transport)
        ListRow {
            SegmentedControl(
                options = transports.map { transportLabel(it) },
                selectedIndex = transports.indexOf(draft.transport),
                onSelect = { i -> onEdit { it.copy(transport = transports[i]) } },
                modifier = Modifier
                    .weight(1f)
                    .semantics { contentDescription = describe }
            )
        }
    }
}

@Composable
private fun WarningSection(text: String) {
    val orange = LpmTheme.colors.orange
    ListSection {
        ListRow {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    painterResource(DesignR.drawable.ic_warning_fill),
                    contentDescription = null,
                    tint = orange,
                    modifier = Modifier.size(16.dp)
                )
                Spacer(Modifier.size(8.dp))
                Text(
                    text = text,
                    style = LpmTheme.typography.footnote,
                    color = orange
                )
            }
        }
    }
}

/** A form section whose header turns amber while the field under it is what's wrong. */
@Composable
internal fun McpFormSection(
    label: String,
    invalid: Boolean,
    footer: (@Composable () -> Unit)? = null,
    content: @Composable () -> Unit
) {
    val colors = LpmTheme.colors
    ListSection(
        headerContent = {
            Text(
                text = label,
                style = LpmTheme.typography.headline,
                color = if (invalid) colors.orange else colors.secondaryLabel
            )
        },
        footerContent = footer,
        content = content
    )
}

/** A monospaced field in its own row, read aloud as [label]. */
@Composable
internal fun McpTextRow(
    value: String,
    onChange: (String) -> Unit,
    placeholder: String,
    label: String,
    modifier: Modifier = Modifier,
    keyboard: KeyboardType = KeyboardType.Ascii,
    minLines: Int = 1,
    maxLines: Int = 1
) {
    ListRow {
        PlainTextField(
            value = value,
            onValueChange = onChange,
            placeholder = placeholder,
            textStyle = McpFieldStyle.copy(fontSize = LpmTheme.typography.body.fontSize),
            keyboardOptions = McpPlainKeyboard.copy(keyboardType = keyboard),
            minLines = minLines,
            maxLines = maxLines,
            modifier = modifier
                .weight(1f)
                .semantics { contentDescription = label }
        )
    }
}
