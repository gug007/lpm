package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import kotlin.math.ceil

internal val AskMoreLinesBar = 24.dp

/**
 * How many lines [line] tall are still below a scroll with [hidden] left to go, the ones
 * the [bar] that says so covers among them; 0 at its end. All in pixels.
 */
internal fun askLinesLeft(hidden: Int, bar: Float, line: Float): Int =
    if (hidden <= 1 || hidden == Int.MAX_VALUE) 0 else ceil((hidden + bar) / line).toInt()

/**
 * "21 more lines below", over the end of what's in view of a long command: a tap goes to
 * its end (iOS `AskMoreLines`, the desktop's ConversationAskScroll).
 */
@Composable
internal fun AskMoreLines(count: Int, onEnd: () -> Unit, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    Column(
        modifier
            .fillMaxWidth()
            .background(colors.menuBackground)
            .clickable(role = Role.Button, onClick = onEnd)
    ) {
        HorizontalDivider(thickness = 0.5.dp, color = colors.separator)
        Row(
            Modifier
                .height(AskMoreLinesBar)
                .padding(horizontal = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_arrow_downward),
                contentDescription = null,
                tint = colors.label,
                modifier = Modifier.size(12.dp)
            )
            Text(
                text = pluralStringResource(R.plurals.ui_agent_ask_more_lines, count, count),
                style = LpmTheme.typography.caption1.copy(
                    fontWeight = FontWeight.SemiBold,
                    fontFeatureSettings = "tnum"
                ),
                color = colors.label,
                maxLines = 1
            )
        }
    }
}
