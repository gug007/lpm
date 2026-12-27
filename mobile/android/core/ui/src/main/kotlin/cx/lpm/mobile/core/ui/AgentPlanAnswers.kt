package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogOption

/**
 * The question a plan waits on, under its full page, with the card's own answers and why the
 * last one didn't land (iOS `ConversationProposalAnswers`). None is highlighted, as no
 * keyboard picks one here.
 */
@Composable
fun AgentPlanAnswers(
    ask: AgentAsk,
    onPick: (AgentDialogOption) -> Unit,
    modifier: Modifier = Modifier
) {
    val dialog = ask.read.dialog ?: return
    val typography = LpmTheme.typography
    val enabled = !ask.busy && !ask.acting
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = dialog.question,
            modifier = Modifier.semantics { heading() },
            style = typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = LpmTheme.colors.label
        )
        dialog.options.forEach { option ->
            key(option.key) {
                AgentAskOption(
                    option = option.copy(selected = false),
                    inConversation = true,
                    writes = ask.input,
                    sending = ask.picking == option.key,
                    busy = ask.busy,
                    enabled = enabled,
                    onClick = { onPick(option) },
                    inComposer = ask.composer
                )
            }
        }
        ask.error?.let { error ->
            StatusLine(
                if (error.startsWith(CHANGED)) {
                    stringResource(R.string.ui_agent_plan_changed)
                } else {
                    error
                },
                DesignR.drawable.ic_error,
                LpmTheme.colors.red
            )
        }
    }
}

/** What the Mac says when the question on screen isn't the one answered. */
private const val CHANGED = "The question changed"
