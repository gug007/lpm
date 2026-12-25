package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.ui.tint

/**
 * An opened to-do whose [agent] waits for an answer: who, what to do, and the way there
 * (iOS `TodoNeedsYouSection`, the desktop's TodoRunningCard).
 */
@Composable
internal fun TodoNeedsYouSection(agent: String, onOpenTab: () -> Unit) {
    val tint = AgentState.NeedsYou.tint
    ListSection {
        Column(
            Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_notifications_fill),
                    contentDescription = null,
                    tint = tint,
                    modifier = Modifier.size(18.dp)
                )
                Text(
                    text = stringResource(R.string.todos_needs_you, agent),
                    style = LpmTheme.typography.headline,
                    color = tint
                )
            }
            Text(
                text = stringResource(R.string.todo_needs_you_body),
                style = LpmTheme.typography.subheadline,
                color = LpmTheme.colors.secondaryLabel
            )
        }
        ListRow(onClick = onOpenTab) {
            Text(stringResource(R.string.todo_open_tab), color = LpmTheme.colors.tint)
        }
    }
}
