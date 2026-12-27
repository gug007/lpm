package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow

/**
 * Set in front of a forked session's name: which fork of the conversation it is, in the
 * color its name reads in ([agent]'s). The original has none.
 */
@Composable
fun ForkNumber(n: Int, agent: ProjectAgentRow?, modifier: Modifier = Modifier) {
    val label = stringResource(R.string.ui_fork_number, n)
    val tint = agent?.nameTint ?: LpmTheme.colors.label
    Row(
        modifier = modifier
            .alpha(FORK_ALPHA)
            .clearAndSetSemantics { contentDescription = label },
        horizontalArrangement = Arrangement.spacedBy(2.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_call_split),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(14.dp)
        )
        Text(
            text = n.toString(),
            style = LpmTheme.typography.caption2.copy(
                fontWeight = FontWeight.Medium,
                fontFeatureSettings = "tnum"
            ),
            color = tint,
            maxLines = 1
        )
    }
}

private val ProjectAgentRow.nameTint: Color
    @Composable
    get() = when {
        seen -> LpmTheme.colors.secondaryLabel
        pause != null -> agentPausedTint
        limit != null -> agentLimitTint
        state == AgentState.Idle -> LpmTheme.colors.label
        else -> state.tint
    }

private const val FORK_ALPHA = 0.85f
