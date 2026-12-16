package cx.lpm.mobile.feature.terminal

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TerminalRun
import cx.lpm.mobile.core.ui.barTitleLineStyle

/**
 * On a plain terminal's title while the Mac will tell when its command ends (iOS
 * `TerminalTellLine`): a bell, the command, and how long it has been at it.
 */
@Composable
internal fun TerminalTellLine(run: TerminalRun, modifier: Modifier = Modifier) {
    val color = LpmTheme.colors.secondaryLabel
    val took = run.startedAt?.let { elapsed(it, until = null) }
    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_notifications_fill),
            contentDescription = stringResource(R.string.terminal_tells_when),
            tint = color,
            modifier = Modifier.size(10.dp)
        )
        Text(
            text = listOfNotNull(run.name.takeIf { it.isNotEmpty() }, took).joinToString(" · "),
            style = barTitleLineStyle(FontWeight.SemiBold),
            color = color,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
