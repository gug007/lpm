package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.refuses
import cx.lpm.mobile.feature.terminal.R

/**
 * Over the message box when a message was sent while the agent waits for a yes or a no: it
 * goes with either, as the question card's note buttons do (the desktop's
 * ComposerAskChoice).
 */
@Composable
internal fun ComposerAskChoice(
    choice: AskChoice,
    canSend: Boolean,
    onPick: (AgentDialogOption) -> Unit,
    onCancel: () -> Unit,
    modifier: Modifier = Modifier
) {
    ComposerAskLine(
        what = stringResource(R.string.composer_choice, choice.agent),
        about = stringResource(R.string.composer_choice_about),
        close = stringResource(R.string.composer_choice_put_away),
        onClose = onCancel,
        modifier = modifier,
        lines = 2
    ) {
        choice.answers.forEach { answer ->
            ComposerAskLineButton(
                stringResource(
                    if (answer.refuses) {
                        R.string.composer_choice_no
                    } else {
                        R.string.composer_choice_yes
                    }
                ),
                enabled = canSend,
                onClick = { onPick(answer) }
            )
        }
    }
}
