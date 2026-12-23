package cx.lpm.mobile.feature.git.review

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** How much of a file goes in the commit. */
internal enum class CommitTick(val icon: Int) {
    All(DesignR.drawable.ic_check_circle_fill),
    Some(DesignR.drawable.ic_do_not_disturb_on_fill),
    None(DesignR.drawable.ic_circle)
}

@Composable
internal fun CommitCheckmark(tick: CommitTick) {
    val colors = LpmTheme.colors
    Icon(
        painter = painterResource(tick.icon),
        contentDescription = null,
        tint = if (tick == CommitTick.None) colors.secondaryLabel else colors.tint,
        modifier = Modifier.size(24.dp)
    )
}
