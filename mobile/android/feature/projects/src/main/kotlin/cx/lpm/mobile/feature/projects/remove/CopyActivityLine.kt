package cx.lpm.mobile.feature.projects.remove

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CopyActivity
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.ui.tickingNow

/** The agents and services that removing a copy would stop; nothing while it's idle. */
@Composable
internal fun CopyActivityLine(copy: Project) {
    val now = tickingNow(periodMs = MINUTE_MS)
    val activity = remember(copy, now) { CopyActivity.of(copy, now) } ?: return
    ListRow {
        Icon(
            painterResource(
                if (activity.agents.isEmpty()) {
                    DesignR.drawable.ic_play_arrow_fill
                } else {
                    DesignR.drawable.ic_auto_awesome_fill
                }
            ),
            contentDescription = null,
            tint = LpmTheme.colors.orange,
            modifier = Modifier.size(18.dp)
        )
        Spacer(Modifier.width(10.dp))
        Text(
            activity.text,
            style = LpmTheme.typography.subheadline,
            color = LpmTheme.colors.orange
        )
    }
}

private const val MINUTE_MS = 60_000L
