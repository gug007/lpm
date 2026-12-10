package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ListSectionFooter
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpParse
import cx.lpm.mobile.core.model.McpPastedServer
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.commands.R

/**
 * Paste a server from a README: its JSON (any agent's shape) or the `claude mcp add …`
 * line, and the form fills itself in (iOS `McpPasteBox`, the desktop's McpPasteBox).
 */
@Composable
internal fun McpPasteBox(onUse: (McpPastedServer) -> Unit, onClose: () -> Unit) {
    val colors = LpmTheme.colors
    var text by rememberSaveable { mutableStateOf("") }
    var failed by remember { mutableStateOf(false) }
    val focus = remember { FocusRequester() }
    val use by rememberUpdatedState(onUse)
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
    val fill = { value: String ->
        val server = McpParse.parsePasted(value)
        if (server == null) failed = true else use(server)
    }
    val label = stringResource(R.string.mcp_paste_label)
    ListSection(
        footerContent = {
            ListSectionFooter(
                text = stringResource(
                    if (failed) R.string.mcp_paste_failed else R.string.mcp_paste_hint
                ),
                color = if (failed) colors.orange else colors.secondaryLabel
            )
        }
    ) {
        ListRow {
            PlainTextField(
                value = text,
                onValueChange = { next ->
                    failed = false
                    // A whole server pasted in fills the form at once.
                    val pasted = McpParse.inserted(text, next)
                    text = next
                    if (pasted.length > 1 && McpParse.parsePasted(pasted) != null) fill(pasted)
                },
                placeholder = stringResource(R.string.mcp_paste_placeholder),
                textStyle = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace),
                keyboardOptions = McpPlainKeyboard,
                minLines = 4,
                maxLines = 10,
                modifier = Modifier
                    .weight(1f)
                    .focusRequester(focus)
                    .semantics { contentDescription = label }
            )
        }
        ListRow {
            Row(Modifier.weight(1f)) {
                Text(
                    text = stringResource(R.string.cancel),
                    style = LpmTheme.typography.body,
                    color = colors.tint,
                    modifier = Modifier.clickableNoIndication(onClick = onClose)
                )
                Spacer(Modifier.weight(1f))
                val enabled = text.trimmingWhitespace().isNotEmpty()
                Text(
                    text = stringResource(R.string.mcp_fill_in),
                    style = LpmTheme.typography.body.copy(fontWeight = FontWeight.Medium),
                    color = if (enabled) colors.tint else colors.tertiaryLabel,
                    modifier = Modifier.clickableNoIndication(enabled = enabled, onClick = {
                        fill(text)
                    })
                )
            }
        }
    }
}
