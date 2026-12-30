package cx.lpm.mobile.feature.commands.mcp

import android.text.InputType
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.InterceptPlatformTextInput
import androidx.compose.ui.platform.PlatformTextInputMethodRequest
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpEntryDraft
import cx.lpm.mobile.feature.commands.R

private val Spaces = Regex("\\s+")
private val HeaderPlaceholder = R.string.mcp_header_placeholder
private val VariablePlaceholder = R.string.mcp_variable_placeholder

internal val McpFieldStyle
    @Composable get() = LpmTheme.typography.subheadline.copy(fontFamily = FontFamily.Monospace)

internal val McpPlainKeyboard = KeyboardOptions(
    capitalization = KeyboardCapitalization.None,
    autoCorrectEnabled = false,
    keyboardType = KeyboardType.Ascii
)

/**
 * Keeps the keyboard from rewriting what's typed in [content]: Gboard autocorrects
 * ("github" becomes "GitHub") unless the field asks for no suggestions, which
 * [KeyboardOptions.autoCorrectEnabled] alone doesn't.
 */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
internal fun McpNoSuggestions(content: @Composable () -> Unit) {
    InterceptPlatformTextInput(
        interceptor = { request, next ->
            next.startInputMethod(
                PlatformTextInputMethodRequest { info ->
                    request.createInputConnection(info).also {
                        info.inputType = info.inputType or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
                    }
                }
            )
        },
        content = content
    )
}

/**
 * Environment variables or headers, a name and a value each (iOS `McpEntryRows`, the
 * desktop's McpEnvRows). A value can come from the shell the agent runs in (`${NAME}`)
 * instead of sitting in the file; one already written in the file shows as dots and
 * stays unless replaced. [header]: headers, else variables. [secretNote] is said under a
 * key, token or password written as text; null says nothing.
 */
@Composable
internal fun McpEntryRows(
    label: String,
    header: Boolean,
    entries: List<McpEntryDraft>,
    invalid: Boolean,
    secretNote: String?,
    onChange: (List<McpEntryDraft>) -> Unit
) {
    val noun = stringResource(if (header) R.string.mcp_header else R.string.mcp_variable)
    McpFormSection(label, invalid) {
        entries.forEach { entry ->
            EntryRow(
                entry = entry,
                noun = noun,
                header = header,
                secretNote = secretNote.takeIf { entry.isSecretText },
                onChange = { next ->
                    onChange(entries.map { if (it.id == entry.id) next else it })
                },
                onRemove = { onChange(entries.filter { it.id != entry.id }) }
            )
        }
        McpAddRow(stringResource(R.string.mcp_add_entry, noun)) {
            onChange(entries + McpEntryDraft.blank())
        }
    }
}

@Composable
private fun EntryRow(
    entry: McpEntryDraft,
    noun: String,
    header: Boolean,
    secretNote: String?,
    onChange: (McpEntryDraft) -> Unit,
    onRemove: () -> Unit
) {
    val colors = LpmTheme.colors
    val named = entry.key.ifEmpty { noun }
    ListRow {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                val nameLabel = stringResource(R.string.mcp_entry_name, noun)
                PlainTextField(
                    value = entry.key,
                    onValueChange = { onChange(renamed(entry, it)) },
                    placeholder = stringResource(
                        if (header) HeaderPlaceholder else VariablePlaceholder
                    ),
                    textStyle = McpFieldStyle,
                    keyboardOptions = McpPlainKeyboard,
                    modifier = Modifier
                        .weight(1f)
                        .semantics { contentDescription = nameLabel }
                )
                ShellToggle(entry, named) { onChange(it) }
                PlainIconButton(
                    icon = painterResource(DesignR.drawable.ic_close),
                    contentDescription = stringResource(R.string.mcp_remove_entry, named),
                    onClick = onRemove,
                    tint = colors.secondaryLabel,
                    iconSize = 14.dp,
                    frame = 30.dp
                )
            }
            Value(entry, named, onChange)
            if (secretNote != null) {
                McpNote(
                    text = secretNote,
                    action = stringResource(R.string.mcp_read_from_shell),
                    onAction = { onChange(entry.readFromShell()) }
                )
            }
        }
    }
}

/** "$": the value is read from the agent's shell environment, named after the key. */
@Composable
private fun ShellToggle(entry: McpEntryDraft, named: String, onChange: (McpEntryDraft) -> Unit) {
    val colors = LpmTheme.colors
    val on = entry.fromShell
    val label = stringResource(R.string.mcp_from_shell, named)
    val hint = stringResource(
        if (on) R.string.mcp_from_shell_off_hint else R.string.mcp_from_shell_on_hint
    )
    val flip = {
        onChange(if (on) entry.copy(fromShell = false, value = "") else entry.readFromShell())
    }
    Box(
        modifier = Modifier
            .size(width = 30.dp, height = 28.dp)
            .background(colors.tint.copy(alpha = if (on) 0.15f else 0f), RoundedCornerShape(6.dp))
            .clickableNoIndication(onClick = flip)
            .semantics {
                contentDescription = label
                role = Role.Button
                selected = on
                onClick(label = hint) {
                    flip()
                    true
                }
            },
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = "$",
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
            color = if (on) colors.tint else colors.secondaryLabel
        )
    }
}

@Composable
private fun Value(entry: McpEntryDraft, named: String, onChange: (McpEntryDraft) -> Unit) {
    val colors = LpmTheme.colors
    if (entry.fromShell) {
        val label = stringResource(R.string.mcp_shell_variable_for, named)
        Row(
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(text = "$", style = McpFieldStyle, color = colors.tint)
            PlainTextField(
                value = entry.value,
                onValueChange = { onChange(entry.copy(value = it.replace(Spaces, ""))) },
                placeholder = entry.shellName.ifEmpty {
                    stringResource(R.string.mcp_shell_placeholder)
                },
                textStyle = McpFieldStyle,
                keyboardOptions = McpPlainKeyboard,
                modifier = Modifier
                    .weight(1f)
                    .semantics { contentDescription = label }
            )
        }
        return
    }
    val label = stringResource(R.string.mcp_value_of, named)
    val secret = entry.looksSecret
    PlainTextField(
        value = entry.value,
        onValueChange = { onChange(entry.copy(value = it)) },
        placeholder = stringResource(
            if (secret &&
                entry.hidden
            ) {
                R.string.mcp_kept_placeholder
            } else {
                R.string.mcp_value_placeholder
            }
        ),
        textStyle = McpFieldStyle,
        keyboardOptions = if (secret) {
            McpPlainKeyboard.copy(keyboardType = KeyboardType.Password)
        } else {
            McpPlainKeyboard
        },
        visualTransformation = if (secret) {
            PasswordVisualTransformation()
        } else {
            VisualTransformation.None
        },
        modifier = Modifier.semantics { contentDescription = label }
    )
}

/** A variable still named after its key follows the key. */
private fun renamed(entry: McpEntryDraft, next: String): McpEntryDraft {
    val renamed = entry.copy(key = next.replace(Spaces, ""))
    val follows = entry.fromShell && entry.value == entry.shellName
    return if (follows) renamed.copy(value = renamed.shellName) else renamed
}

/** A section's "Add …" row, in the tint with a plus. */
@Composable
internal fun McpAddRow(text: String, onClick: () -> Unit) {
    val tint = LpmTheme.colors.tint
    ListRow(
        onClick = onClick,
        leading = {
            Icon(painterResource(DesignR.drawable.ic_add), contentDescription = null, tint = tint)
        }
    ) {
        Text(text = text, style = LpmTheme.typography.body, color = tint)
    }
}
