package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

private val FieldShape = RoundedCornerShape(8.dp)

/**
 * The field of an MCP server's form that takes words, and its Set; with [onClear], where it
 * holds more than it shows, Clear too.
 */
@Composable
internal fun McpFormText(
    text: String,
    long: Boolean,
    label: String,
    enabled: Boolean,
    focus: Boolean,
    onFocus: () -> Unit,
    onChange: (String) -> Unit,
    onSet: () -> Unit,
    onClear: (() -> Unit)?
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.subheadline.copy(color = colors.label)
    val requester = remember { FocusRequester() }
    val takeFocus by rememberUpdatedState(onFocus)
    LaunchedEffect(focus) {
        if (!focus) return@LaunchedEffect
        takeFocus()
        requester.requestFocus()
    }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            BasicTextField(
                value = text,
                onValueChange = { onChange(it.replace('\n', ' ').replace('\r', ' ')) },
                modifier = Modifier
                    .weight(1f)
                    .focusRequester(requester)
                    .semantics { contentDescription = label },
                enabled = enabled,
                textStyle = style,
                singleLine = true,
                cursorBrush = SolidColor(colors.tint),
                keyboardOptions = KeyboardOptions(
                    autoCorrectEnabled = false,
                    imeAction = ImeAction.Done
                ),
                keyboardActions = KeyboardActions(onDone = { onSet() }),
                decorationBox = { field ->
                    Box(
                        modifier = Modifier
                            .heightIn(min = 36.dp)
                            .background(colors.label.copy(alpha = 0.05f), FieldShape)
                            .border(1.dp, colors.orange.copy(alpha = 0.45f), FieldShape)
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        contentAlignment = Alignment.CenterStart
                    ) {
                        if (text.isEmpty()) {
                            Text(
                                stringResource(R.string.ui_mcp_form_placeholder),
                                style = style,
                                color = colors.placeholderText,
                                maxLines = 1
                            )
                        }
                        field()
                    }
                }
            )
            McpFormButton(
                stringResource(R.string.ui_mcp_form_set),
                enabled && !long,
                onClick = onSet
            )
            onClear?.let {
                McpFormButton(
                    stringResource(R.string.ui_mcp_form_clear),
                    enabled,
                    McpFormLook.Quiet,
                    onClick = it
                )
            }
        }
        if (onClear != null && !long) {
            Text(
                stringResource(R.string.ui_mcp_form_cut),
                style = LpmTheme.typography.caption1,
                color = colors.secondaryLabel
            )
        }
        if (long) {
            Text(
                stringResource(R.string.ui_agent_ask_too_long),
                style = LpmTheme.typography.caption1,
                color = colors.red
            )
        }
    }
}
