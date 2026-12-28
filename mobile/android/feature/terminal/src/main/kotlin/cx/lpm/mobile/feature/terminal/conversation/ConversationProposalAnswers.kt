package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.refuses
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.AgentPlanAnswers

/**
 * The question a plan waits on, under its full page. One picked answers the agent and
 * closes the page ([onClose]), the message box then to write in when it says so; what to
 * change is written there from the start (the desktop's ConversationProposalAnswers).
 */
@Composable
internal fun ConversationProposalAnswers(
    actions: ConversationActions,
    onClose: (writing: Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val ask = actions.ask()
    var picked by remember { mutableStateOf<AgentDialogOption?>(null) }
    var sent by remember { mutableStateOf(false) }
    val close by rememberUpdatedState(onClose)
    LaunchedEffect(picked, ask) {
        val answer = picked ?: return@LaunchedEffect
        when {
            ask?.picking != null -> sent = true
            ask?.error != null -> if (sent) picked = null
            ask == null || ask.answered || sent -> close(answer.refuses || answer.chat)
        }
    }
    if (ask?.asksAboutPlan != true) return
    Column(modifier.fillMaxWidth()) {
        HorizontalDivider(color = LpmTheme.colors.separator)
        AgentPlanAnswers(
            ask = ask,
            onPick = { option ->
                when {
                    ask.input && option.input ->
                        onClose(actions.onAnswerInComposer?.invoke(option) == true)

                    option.typed && !option.chat -> {
                        actions.onPick(option, null)
                        onClose(false)
                        actions.onShowTerminal()
                    }

                    else -> {
                        sent = false
                        picked = option
                        actions.onPick(option, null)
                    }
                }
            },
            modifier = Modifier.readable().padding(horizontal = 16.dp, vertical = 12.dp)
        )
    }
}

private val AgentAsk.asksAboutPlan: Boolean get() = read.dialog?.asksAboutPlan == true
