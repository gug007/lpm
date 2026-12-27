package cx.lpm.mobile.feature.projects.agents

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.ActionTint
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AGENT_SCHEDULED
import cx.lpm.mobile.core.model.AgentLimit
import cx.lpm.mobile.core.model.AgentPause
import cx.lpm.mobile.core.ui.agentLimitTint
import cx.lpm.mobile.core.ui.agentPausedTint
import cx.lpm.mobile.core.ui.tickingNow

/**
 * A word at the end of an agent's row, where a mark alone wouldn't say enough:
 * "1 shell", "Scheduled", "Limit · 2h".
 */
@Composable
internal fun AgentRowChip(
    @DrawableRes icon: Int,
    text: String,
    tint: Color,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .background(tint.copy(alpha = CHIP_FILL_ALPHA), RoundedCornerShape(6.dp))
            .padding(horizontal = 7.dp, vertical = 2.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(icon),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(11.dp)
        )
        Text(
            text = text,
            style = LpmTheme.typography.caption1.copy(
                fontWeight = FontWeight.Medium,
                fontFeatureSettings = "tnum"
            ),
            color = tint,
            maxLines = 1
        )
    }
}

/** "1 shell": what a paused agent waits on, in place of its row's mark. */
@Composable
internal fun AgentShellChip(pause: AgentPause, modifier: Modifier = Modifier) =
    AgentRowChip(R.drawable.ic_pause_fill, pause.shellsLabel, agentPausedTint, modifier)

/**
 * In place of a finished agent's check while it has something scheduled: it will start on
 * it by itself. The desktop's AgentScheduledChip.
 */
@Composable
internal fun AgentScheduledChip(modifier: Modifier = Modifier) = AgentRowChip(
    R.drawable.ic_schedule,
    AGENT_SCHEDULED,
    ActionTint.of("cyan")?.text(LpmTheme.colors.isDark) ?: LpmTheme.colors.tint,
    modifier
)

/** In place of a stopped agent's mark and clock when its plan ran out. */
@Composable
internal fun AgentLimitChip(limit: AgentLimit, modifier: Modifier = Modifier) {
    val now = tickingNow(periodMs = MINUTE_MS).toDouble()
    AgentRowChip(
        R.drawable.ic_hourglass,
        limit.words(now),
        if (limit.isOver(now)) LpmTheme.colors.green else agentLimitTint,
        modifier
    )
}

private const val CHIP_FILL_ALPHA = 0.16f
private const val MINUTE_MS = 60_000L
