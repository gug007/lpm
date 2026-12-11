package cx.lpm.mobile.feature.speech.catchup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.AgentMark
import cx.lpm.mobile.core.ui.AgentMarkIcon

/**
 * Whose reply is being read (iOS `CatchUpHeading`): the agent's mark, its tab, then where
 * it is and how long ago it finished.
 */
@Composable
internal fun CatchUpHeading(item: CatchUpItem, modifier: Modifier = Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            AgentMark.of(item.reply.row.provider)?.let {
                AgentMarkIcon(it, Modifier.size(20.dp))
            }
            Text(
                text = item.title,
                style = LpmTheme.typography.title3.copy(fontWeight = FontWeight.Bold),
                color = LpmTheme.colors.label,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
        CatchUpDetail(item, LpmTheme.typography.subheadline, maxLines = 2)
    }
}
