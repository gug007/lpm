package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.focusTarget
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpDraft
import cx.lpm.mobile.core.model.McpField
import cx.lpm.mobile.core.model.McpIssue
import cx.lpm.mobile.core.model.McpPastedServer
import cx.lpm.mobile.core.model.McpProblem
import cx.lpm.mobile.core.model.McpServerList
import cx.lpm.mobile.core.model.McpTransport
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.commands.R

/** What the form's fields and buttons do. */
@Immutable
internal class McpFormActions(
    val edit: ((McpDraft) -> McpDraft) -> Unit,
    val setName: (String) -> Unit,
    val setCommand: (String) -> Unit,
    /** Fills the form in from a pasted server. */
    val use: (McpPastedServer) -> Unit,
    val closePaste: () -> Unit,
    /** Lets the saved server start in this project, leaving the form as it is. */
    val allow: () -> Unit
)

/**
 * The fields of an MCP server's edit screen (iOS `McpServerFormFields`). What's wrong
 * shows once something changed, one thing at a time, in the order the desktop checks.
 */
@Composable
internal fun McpServerFormFields(
    draft: McpDraft,
    list: McpServerList?,
    pasting: Boolean,
    filled: Boolean,
    actions: McpFormActions,
    modifier: Modifier = Modifier
) {
    val onEdit = actions.edit
    val shown = if (draft.isDirty || draft.missingAccounts(list)) draft.issue(list) else null
    val secretNote = LocalResources.current.secretNote(draft)
    val form = remember { FocusRequester() }
    // The field a server was pasted in leaves as the others fill in. Leaving with the focus,
    // it hands it to one whose new text isn't laid out yet, which crashes Compose.
    val use = { server: McpPastedServer ->
        form.requestFocus()
        actions.use(server)
    }
    Column(
        modifier
            .fillMaxSize()
            .focusRequester(form)
            .focusTarget()
            .verticalScroll(rememberScrollState())
            .padding(top = ListDefaults.ContentTopPadding - 12.dp, bottom = 16.dp)
    ) {
        if (!filled) McpPasteField(use)
        draft.problem(list)?.let { BlockedSection(it, draft, actions.allow) }
        noteText(draft, list)?.let { NoteSection(it) }
        if (pasting) McpPasteBox(onUse = use, onClose = actions.closePaste)
        NameSection(draft, shown, actions)
        if (draft.transport == McpTransport.Stdio) {
            McpFormSection(stringResource(R.string.mcp_command), shown?.field == McpField.Command) {
                McpTextRow(
                    value = draft.command,
                    onChange = actions.setCommand,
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
                secretNote = secretNote,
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
                secretNote = secretNote,
                onChange = { next -> onEdit { it.copy(headers = next) } }
            )
        }
        McpPlaceSection(draft, hasProject = list?.hasProject == true, onEdit = onEdit)
        McpAgentsSection(draft, invalid = shown?.field == McpField.Agents, onEdit = onEdit)
        shown?.let { NoteSection(issueText(it.text)) }
    }
}

@Composable
private fun NameSection(draft: McpDraft, shown: McpIssue?, actions: McpFormActions) {
    McpFormSection(stringResource(R.string.mcp_name), shown?.field == McpField.Name) {
        McpTextRow(
            value = draft.name,
            onChange = actions.setName,
            placeholder = stringResource(R.string.mcp_name_placeholder),
            label = stringResource(R.string.mcp_name)
        )
        val transports = McpTransport.entries
        val describe = stringResource(R.string.mcp_transport)
        ListRow {
            SegmentedControl(
                options = transports.map { transportLabel(it) },
                selectedIndex = transports.indexOf(draft.transport),
                onSelect = { i -> actions.edit { it.copy(transport = transports[i]) } },
                modifier = Modifier
                    .weight(1f)
                    .semantics { contentDescription = describe }
            )
        }
    }
}

@Composable
private fun NoteSection(text: String) {
    ListSection { ListRow { McpNote(text) } }
}

/** Why an agent doesn't use a server that is set up right, and Allow when that's the way out. */
@Composable
private fun BlockedSection(problem: McpProblem, draft: McpDraft, onAllow: () -> Unit) {
    if (problem.kind != "approval" && problem.kind != "trust") return
    val runsCommand = draft.transport == McpTransport.Stdio
    ListSection {
        ListRow {
            McpNote(
                text = LocalResources.current.blocked(problem, runsCommand),
                action = stringResource(R.string.mcp_allow).takeIf { problem.kind == "approval" },
                onAction = onAllow
            )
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
