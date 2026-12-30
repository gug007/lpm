package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.TerminalViewChoice
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.TerminalSlots

/** The composer under a terminal: its ground, the key bar, and the terminal's own tools. */
@Composable
internal fun ComposerRoute(
    target: ComposerTarget,
    project: Project,
    background: Color,
    slots: TerminalSlots,
    onHideTerminalKeyboard: () -> Unit,
    onPreviewFile: (String) -> Unit,
    modifier: Modifier = Modifier,
    onManageCommands: (() -> Unit)? = null,
    onSaveAsCommand: ((String) -> Unit)? = null,
    onStop: (() -> Unit)? = null,
    stopping: Boolean = false,
    view: TerminalViewChoice? = null,
    replies: Boolean = true
) {
    val duplicates = slots.duplicateSheet
    val todos = slots.todosSheet
    ComposerHost(
        target = target,
        modifier = modifier,
        mode = ComposerMode(
            look = ComposerLook(
                background = background,
                field = LpmTheme.colors.label.copy(alpha = FIELD_ALPHA),
                placeholder = stringResource(R.string.composer_placeholder)
            ),
            onPreviewFile = onPreviewFile,
            onHideTerminalKeyboard = onHideTerminalKeyboard,
            onStop = onStop,
            stopping = stopping,
            onManageCommands = onManageCommands,
            onSaveAsCommand = onSaveAsCommand,
            view = view,
            replies = replies,
            memorySheet = slots.memorySheet,
            todosSheet = todos?.let { sheet ->
                { onDismiss -> sheet(target.project, target.session, onDismiss) }
            },
            duplicateSheet = duplicates?.let { sheet ->
                { run, onDuplicated, onDismiss ->
                    sheet(project, run, onDuplicated, onDismiss)
                }
            }
        )
    )
}

private const val FIELD_ALPHA = 0.08f
