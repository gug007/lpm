package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.component.markdownPlainText
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.feature.terminal.R

/**
 * What the agent said, with the files it names opening and a long-press menu to copy,
 * quote or share it, or fork the session.
 */
@Composable
internal fun ConversationAnswer(
    text: String,
    links: ConversationFileLinks,
    onOpenPath: (String) -> Unit,
    onCompose: (String) -> Unit,
    modifier: Modifier = Modifier,
    onFork: (() -> Unit)? = null,
    onForkCopy: (() -> Unit)? = null,
    onRunCommand: ((String) -> Unit)? = null
) {
    var menuOpen by remember { mutableStateOf(false) }
    val copy = rememberCopy()
    val context = LocalContext.current
    Box(modifier) {
        MarkdownText(
            text = text,
            selectable = false,
            spanLink = links::path,
            onSpanLink = onOpenPath,
            onLongPress = { menuOpen = true },
            run = onRunCommand
        )
        ContextMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
            ContextMenuItem(
                title = stringResource(R.string.conversation_copy),
                onClick = { copy(markdownPlainText(text)) },
                icon = painterResource(DesignR.drawable.ic_content_copy)
            )
            ContextMenuItem(
                title = stringResource(R.string.conversation_copy_markdown),
                onClick = { copy(text) },
                icon = painterResource(DesignR.drawable.ic_article)
            )
            ContextMenuItem(
                title = stringResource(R.string.conversation_quote),
                onClick = { onCompose(quoted(markdownPlainText(text))) },
                icon = painterResource(DesignR.drawable.ic_format_quote)
            )
            ContextMenuItem(
                title = stringResource(R.string.conversation_share),
                onClick = { context.shareText(markdownPlainText(text)) },
                icon = painterResource(DesignR.drawable.ic_ios_share)
            )
            if (onFork != null || onForkCopy != null) ContextMenuDivider()
            onFork?.let {
                ContextMenuItem(
                    title = stringResource(R.string.conversation_fork),
                    onClick = it,
                    icon = painterResource(DesignR.drawable.ic_fork_right)
                )
            }
            onForkCopy?.let {
                ContextMenuItem(
                    title = stringResource(R.string.conversation_fork_copy),
                    onClick = it,
                    icon = painterResource(DesignR.drawable.ic_library_add)
                )
            }
        }
    }
}

/** Each line quoted, ready for the reply under it. */
internal fun quoted(text: String): String =
    text.split("\n").joinToString("\n") { if (it.isEmpty()) ">" else "> $it" } + "\n\n"
