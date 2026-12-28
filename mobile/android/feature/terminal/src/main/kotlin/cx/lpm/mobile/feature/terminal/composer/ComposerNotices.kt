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
    val onReopenClosed: () -> Unit
)

/**
 * The composer's toast: a send problem, a saved draft, a History pick added after the
 * draft, an issue that couldn't be read, a failed rewrite, an attachment that can't go,
 * an answer to the agent's question that didn't, a message held while it waits on one, one
 * that stayed in the agent's queue, or a prompt just closed.
 */
@Composable
internal fun ComposerNotices(
    state: ComposerUiState,
    actions: ComposerNoticeActions,
    modifier: Modifier = Modifier
) {
    val warning = state.sendWarning
    val restore = state.restore
    val notice = state.commandNotice
    val problem = state.askProblem
    val closed = state.composer.closed
    val stayed = state.stayed
    val (text, dismiss) = when {
        warning != null -> stringResource(warning, state.noun) to actions.onDismissWarning

        problem == AskAnswerProblem.Unanswered ->
            stringResource(R.string.composer_answer_question_first) to actions.onDismissAskProblem

        problem == AskAnswerProblem.Changed ->
            stringResource(R.string.composer_ask_changed) to actions.onDismissAskProblem

        problem == AskAnswerProblem.TooLong ->
            stringResource(UiR.string.ui_agent_ask_too_long) to actions.onDismissAskProblem

        problem is AskAnswerProblem.Failed ->
            stringResource(R.string.composer_ask_failed, problem.error) to
                actions.onDismissAskProblem

        stayed != null -> stayed.title to actions.onDismissStayed

        closed != null ->
            stringResource(R.string.composer_prompt_closed) to actions.onForgetClosed

        restore != null ->
            stringResource(R.string.composer_added_after_draft) to actions.onDismissRestore

        notice is CommandNotice.FillIn ->
            stringResource(R.string.composer_fill_in, notice.variables) to
                actions.onDismissCommandNotice

        notice is CommandNotice.Failed -> notice.error to actions.onDismissCommandNotice

        state.issueError != null -> state.issueError to actions.onDismissIssueError

        state.queueError != null -> state.queueError to actions.onDismissQueueError

        state.composer.transformError != null ->
            state.composer.transformError to actions.onDismissRewriteError

        state.composer.uploadError != null ->
            state.composer.uploadError to actions.onDismissUploadError

        state.slowLinkMs != null ->
            stringResource(R.string.composer_slow_link, state.slowLinkMs) to
                actions.onDismissSlowLink

        else -> null to {}
    }
    val (action, onAction) = when {
        warning == R.string.composer_saved_to_drafts ->
            stringResource(R.string.composer_open_drafts) to actions.onOpenDrafts

        warning == null && stayed != null -> null to {}

        warning == null && problem == null && closed != null ->
            stringResource(R.string.composer_undo) to actions.onReopenClosed

        warning == null && restore != null ->
            stringResource(R.string.composer_undo) to { actions.onRestore(restore) }

        else -> null to {}
    }
    val detail = when {
        warning != null -> null

        problem == AskAnswerProblem.Unanswered ->
            stringResource(R.string.composer_answer_question_first_detail)

        problem == null && stayed != null -> stayed.detail

        problem == null && closed != null -> "“${closed.preview}”"

        else -> null
    }
    ComposerToast(
        text = text,
        onDismiss = dismiss,
        modifier = modifier,
        detail = detail,
        action = action,
        // Undo takes the closed prompt itself, and dismissing would let its files go first.
        actionDismisses = dismiss !== actions.onForgetClosed,
        onAction = onAction
    )
}
