package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.ui.ComposerToast
import cx.lpm.mobile.core.ui.R as UiR
import cx.lpm.mobile.feature.terminal.R

/** What the composer's toast does: dismiss each kind of notice, and its buttons. */
internal class ComposerNoticeActions(
    val onDismissWarning: () -> Unit,
    val onDismissCommandNotice: () -> Unit,
    val onDismissIssueError: () -> Unit,
    val onDismissQueueError: () -> Unit,
    val onDismissRewriteError: () -> Unit,
    val onDismissUploadError: () -> Unit,
    val onDismissRestore: () -> Unit,
    val onDismissSlowLink: () -> Unit,
    val onDismissAskProblem: () -> Unit,
    val onDismissStayed: () -> Unit,
    val onOpenDrafts: () -> Unit,
    val onRestore: (ComposerRestore) -> Unit,
    val onForgetClosed: () -> Unit,
    val onReopenClosed: () -> Unit,
    val onDismissTodo: () -> Unit,
    /** Opens the project's to-dos; null where the app shows none here. */
    val onOpenTodos: (() -> Unit)?
)

/**
 * The composer's toast: a send problem, a saved draft, a History pick added after the
 * draft, an issue that couldn't be read, a failed rewrite, an attachment that can't go,
 * an answer to the agent's question that didn't, a message held while it waits on one, one
 * that stayed in the agent's queue, words of the chat kept as a to-do, or a prompt just
 * closed.
 */
@Composable
internal fun ComposerNotices(
    state: ComposerUiState,
    actions: ComposerNoticeActions,
    modifier: Modifier = Modifier
) {
    val shown = shownNotice(state, actions)
    ComposerToast(
        text = shown?.text,
        onDismiss = shown?.onDismiss ?: {},
        modifier = modifier,
        detail = shown?.detail,
        action = shown?.action,
        actionDismisses = shown?.actionDismisses ?: true,
        onAction = shown?.onAction ?: {}
    )
}

private class Notice(
    val text: String,
    val onDismiss: () -> Unit,
    val detail: String? = null,
    val action: String? = null,
    val actionDismisses: Boolean = true,
    val onAction: () -> Unit = {}
)

/** The one to show, a send problem before the rest. */
@Composable
private fun shownNotice(state: ComposerUiState, actions: ComposerNoticeActions): Notice? {
    val warning = state.sendWarning
    val restore = state.restore
    val notice = state.commandNotice
    val problem = state.askProblem
    val closed = state.composer.closed
    val stayed = state.stayed
    val todo = state.composer.todoNotice
    return when {
        warning == R.string.composer_saved_to_drafts -> Notice(
            text = stringResource(R.string.composer_saved_to_drafts),
            onDismiss = actions.onDismissWarning,
            action = stringResource(R.string.composer_open_drafts),
            onAction = actions.onOpenDrafts
        )

        warning != null ->
            Notice(stringResource(warning, state.noun), actions.onDismissWarning)

        problem != null -> Notice(
            text = askProblemText(problem),
            onDismiss = actions.onDismissAskProblem,
            detail = if (problem == AskAnswerProblem.Unanswered) {
                stringResource(R.string.composer_answer_question_first_detail)
            } else {
                null
            }
        )

        stayed != null -> Notice(stayed.title, actions.onDismissStayed, detail = stayed.detail)

        todo is TodoNotice.Saved -> Notice(
            text = stringResource(R.string.composer_todo_saved, todo.project),
            onDismiss = actions.onDismissTodo,
            action = actions.onOpenTodos?.let { stringResource(R.string.composer_open_todos) },
            onAction = actions.onOpenTodos ?: {}
        )

        todo is TodoNotice.Offline ->
            Notice(stringResource(R.string.composer_todo_offline), actions.onDismissTodo)

        closed != null -> Notice(
            text = stringResource(R.string.composer_prompt_closed),
            onDismiss = actions.onForgetClosed,
            detail = "“${closed.preview}”",
            action = stringResource(R.string.composer_undo),
            // Undo takes the closed prompt itself, and dismissing would let its files go first.
            actionDismisses = false,
            onAction = actions.onReopenClosed
        )

        restore != null -> Notice(
            text = stringResource(R.string.composer_added_after_draft),
            onDismiss = actions.onDismissRestore,
            action = stringResource(R.string.composer_undo),
            onAction = { actions.onRestore(restore) }
        )

        notice is CommandNotice.FillIn -> Notice(
            stringResource(R.string.composer_fill_in, notice.variables),
            actions.onDismissCommandNotice
        )

        notice is CommandNotice.Failed ->
            Notice(notice.error, actions.onDismissCommandNotice)

        state.issueError != null -> Notice(state.issueError, actions.onDismissIssueError)

        state.queueError != null -> Notice(state.queueError, actions.onDismissQueueError)

        state.composer.transformError != null ->
            Notice(state.composer.transformError, actions.onDismissRewriteError)

        state.composer.uploadError != null ->
            Notice(state.composer.uploadError, actions.onDismissUploadError)

        state.slowLinkMs != null -> Notice(
            stringResource(R.string.composer_slow_link, state.slowLinkMs),
            actions.onDismissSlowLink
        )

        else -> null
    }
}

@Composable
private fun askProblemText(problem: AskAnswerProblem): String = when (problem) {
    AskAnswerProblem.Unanswered -> stringResource(R.string.composer_answer_question_first)
    AskAnswerProblem.Changed -> stringResource(R.string.composer_ask_changed)
    AskAnswerProblem.TooLong -> stringResource(UiR.string.ui_agent_ask_too_long)
    is AskAnswerProblem.Failed -> stringResource(R.string.composer_ask_failed, problem.error)
}
