package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTurnEnd
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.feature.terminal.R
import kotlin.math.roundToLong

/**
 * Under a finished turn with no reply to say it: how long the agent worked, the files it
 * changed, and undoing it, [held] while the agent works.
 */
@Composable
internal fun ConversationTurnEndView(
    end: ConversationTurnEnd,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    held: Boolean = false
) {
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        end.worked?.let { worked ->
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_schedule),
                    contentDescription = null,
                    tint = LpmTheme.colors.secondaryLabel,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = stringResource(
                        R.string.conversation_worked,
                        formatDuration(worked.roundToLong())
                    ),
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        }
        end.changes?.let { ConversationChangesCard(it, actions, undo = end.undo, held = held) }
        end.undo?.let { ConversationUndoTurnButton(it, actions, held) }
    }
}
