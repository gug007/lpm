package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.feature.terminal.R
import kotlinx.coroutines.launch

/** A step's long-press menu: its words, its command, what came back, its file, its page. */
@Composable
internal fun ConversationStepMenu(
    expanded: Boolean,
    onDismiss: () -> Unit,
    item: ConversationItem,
    tool: ConversationTool,
    spoken: String,
    actions: ConversationActions
) {
    val copy = rememberCopy()
    val scope = rememberCoroutineScope()
    ContextMenu(expanded = expanded, onDismissRequest = onDismiss) {
        ContextMenuItem(
            title = stringResource(R.string.conversation_copy),
            onClick = { copy(spoken) },
            icon = painterResource(DesignR.drawable.ic_content_copy)
        )
        if (tool.what == "run" && tool.subject.isNotEmpty()) {
            ContextMenuItem(
                title = stringResource(R.string.conversation_copy_command),
                onClick = {
                    scope.launch { actions.command(item)?.let(copy) ?: actions.onCommandUnread() }
                },
                icon = painterResource(DesignR.drawable.ic_terminal)
            )
        }
        val parts = (actions.detail(item) as? ConversationDetail.Parts)?.parts.orEmpty()
        if (parts.size > 1) {
            ContextMenuItem(
                title = stringResource(R.string.conversation_copy_output),
                onClick = { copy(parts.last().text) },
                icon = painterResource(DesignR.drawable.ic_format_align_left)
            )
        }
        if (tool.path.isNotEmpty()) {
            ContextMenuItem(
                title = stringResource(R.string.conversation_copy_path),
                onClick = { copy(tool.path) },
                icon = painterResource(DesignR.drawable.ic_link)
            )
            ContextMenuItem(
                title = stringResource(R.string.conversation_open_file),
                onClick = { actions.onOpenPath(tool.path) },
                icon = painterResource(DesignR.drawable.ic_description)
            )
        }
        if (tool.link.isNotEmpty()) {
            ContextMenuItem(
                title = stringResource(R.string.conversation_copy_link),
                onClick = { copy(tool.link) },
                icon = painterResource(DesignR.drawable.ic_link)
            )
        }
    }
}
