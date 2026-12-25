package cx.lpm.mobile.feature.projects.sync

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.UnfinishedSync

/**
 * Under a project's name in the list while it is only part of one: a synced copy still on
 * its way here.
 */
@Composable
internal fun UnfinishedSyncLine(sync: UnfinishedSync, modifier: Modifier = Modifier) {
    val tint = if (sync.isHeldUp) LpmTheme.colors.orange else LpmTheme.colors.secondaryLabel
    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(sync.icon),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(14.dp)
        )
        Text(
            text = sync.mark(),
            style = LpmTheme.typography.caption1,
            color = tint,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
