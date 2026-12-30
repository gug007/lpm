package cx.lpm.mobile.feature.automations.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R
import cx.lpm.mobile.feature.automations.format.automationCommandLog
import cx.lpm.mobile.feature.automations.ui.CommandBox

/** The run still going, on its own page: everything it has said so far. */
@Composable
fun LiveRunBody(state: AutomationConversationUiState, modifier: Modifier = Modifier) {
    val here = state.here
    val command = state.job?.runKind == "cmd"
    val printed = remember(state.live, command) {
        if (command) automationCommandLog(state.live) else null
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        state.liveStarted?.let {
            Text(
                text = it,
                style = LpmTheme.typography.caption1,
                color = LpmTheme.colors.secondaryLabel
            )
        }
        if (here.run != null) RunLine(here, note = state.liveNote)
        if (printed != null) {
            CommandBox(printed)
        } else if (!command && state.live.isNotEmpty()) {
            LiveMessage(state.live)
        } else if (!here.stopping) {
            Text(
                text = stringResource(R.string.chat_starting),
                style = LpmTheme.typography.subheadline,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}
