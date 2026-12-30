package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpParse
import cx.lpm.mobile.core.model.McpPastedServer
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.commands.R

/**
 * Where a new server starts: what its README shows, pasted, fills in the form below. Text
 * that isn't a server stays, with what it takes (iOS and the desktop's McpPasteField).
 */
@Composable
internal fun McpPasteField(onUse: (McpPastedServer) -> Unit) {
    var text by rememberSaveable { mutableStateOf("") }
    var failed by remember { mutableStateOf(false) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
    val use = { value: String ->
        val server = McpParse.parsePasted(value)
        if (server == null) failed = value.isNotBlank() else onUse(server)
    }
    val label = stringResource(R.string.mcp_paste_field)
    ListSection(footerContent = { PasteFooter(failed) }) {
        ListRow {
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painterResource(DesignR.drawable.ic_content_paste),
                    contentDescription = null,
                    tint = LpmTheme.colors.secondaryLabel,
                    modifier = Modifier.size(20.dp)
                )
                PlainTextField(
                    value = text,
                    onValueChange = { next ->
                        failed = false
                        val whole = isPaste(McpParse.inserted(text, next))
                        text = next
                        if (whole) use(next)
                    },
                    placeholder = label,
                    keyboardOptions = McpPlainKeyboard.copy(imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { use(text) }),
                    modifier = Modifier
                        .weight(1f)
                        .focusRequester(focus)
                        .semantics { contentDescription = label }
                )
            }
        }
    }
}

/** More than the keyboard finishing a word, which comes with its space: JSON or a command line. */
private fun isPaste(inserted: String): Boolean = inserted.length > 1 &&
    ('{' in inserted || inserted.trimmingWhitespace().any(Char::isWhitespace))

@Composable
private fun PasteFooter(failed: Boolean) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (failed) {
            Text(stringResource(R.string.mcp_paste_failed), style = style, color = colors.orange)
        }
        Row(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Line()
            Text(
                stringResource(R.string.mcp_or_fill_in),
                style = style,
                color = colors.secondaryLabel
            )
            Line()
        }
    }
}

@Composable
private fun RowScope.Line() {
    Box(
        Modifier
            .weight(1f)
            .height(1.dp)
            .background(LpmTheme.colors.secondaryLabel.copy(alpha = 0.3f))
    )
}
