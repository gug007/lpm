package cx.lpm.mobile.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.clears
import cx.lpm.mobile.core.model.refuses

/**
 * What's written in this text box is (the desktop's askAnswerWhat): the name of the card's
 * field, and what the message box's banner says it writes.
 */
@Composable
fun AgentDialogOption.answerName(): String = stringResource(
    when {
        approves -> R.string.ui_agent_ask_what_to_change
        amends && refuses -> R.string.ui_agent_ask_what_to_do_instead
        amends -> R.string.ui_agent_ask_what_to_do_next
        checked != null -> R.string.ui_agent_ask_own_choice
        else -> R.string.ui_agent_ask_your_answer
    }
)

/**
 * What to write in this text box, for [agent] (the desktop's askAnswerPlaceholder). It ends
 * in "…", which a field in the card leaves off.
 */
@Composable
fun AgentDialogOption.answerPlaceholder(agent: String): String = when {
    approves -> stringResource(R.string.ui_agent_ask_tell_what_to_change, agent)
    amends && refuses -> stringResource(R.string.ui_agent_ask_tell_what_to_do_instead, agent)
    amends -> stringResource(R.string.ui_agent_ask_tell_what_to_do_next, agent)
    clears -> stringResource(R.string.ui_agent_ask_clear_own_choice)
    checked != null -> stringResource(R.string.ui_agent_ask_add_own_choice)
    else -> stringResource(R.string.ui_agent_ask_type_own_answer)
}
