package cx.lpm.mobile.feature.projects.ci

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CiCheck
import cx.lpm.mobile.core.ui.CiStateIcon
import cx.lpm.mobile.core.ui.tickingNow

/**
 * One check in the CI sheet (iOS `CiCheckRow`): its state, its time against the usual one,
 * and a bar while it runs. [open] is whether its log shows, null for one with no log to
 * show; [showsWorkflow] names its workflow too, in a list with more than one.
 */
@Composable
internal fun CheckRow(check: CiCheck, showsWorkflow: Boolean, open: Boolean?, onOpen: () -> Unit) {
    val colors = LpmTheme.colors
    val turn by animateFloatAsState(if (open == true) 0f else -90f, tween(150), label = "log")
    val now = tickingNow(
        enabled = check.state == CiCheck.State.PENDING && check.time.startedAt != null
    )
    ListRow(
        onClick = if (check.url.isEmpty()) null else onOpen,
        leading = { CiStateIcon(check.state) },
        trailing = {
            if (open != null) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_keyboard_arrow_down),
                    contentDescription = null,
                    tint = colors.secondaryLabel,
                    modifier = Modifier
                        .size(18.dp)
                        .rotate(turn)
                )
            }
        }
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = check.name,
                    style = LpmTheme.typography.body,
                    color = colors.label,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Text(
                    text = check.detail(now),
                    style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum"),
                    color = colors.secondaryLabel,
                    maxLines = 1
                )
            }
            if (showsWorkflow && check.workflow.isNotEmpty()) {
                Text(
                    text = check.workflow,
                    style = LpmTheme.typography.caption1,
                    color = colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            check.time.progress(check.state, now)?.let { CheckProgressBar(it) }
        }
    }
}

@Composable
private fun CheckProgressBar(progress: Float) {
    val colors = LpmTheme.colors
    Box(
        Modifier
            .fillMaxWidth()
            .height(4.dp)
            .clip(CircleShape)
            .background(colors.tertiarySystemFill)
    ) {
        Box(
            Modifier
                .fillMaxHeight()
                .fillMaxWidth(progress)
                .clip(CircleShape)
                .background(colors.orange)
        )
    }
}
