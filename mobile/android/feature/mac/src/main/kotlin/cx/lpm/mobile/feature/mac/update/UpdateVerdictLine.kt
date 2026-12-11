package cx.lpm.mobile.feature.mac.update

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.UpdateVerdict
import cx.lpm.mobile.feature.mac.R

/** What the update offer's button says. */
@get:StringRes
internal val UpdateVerdict.action: Int
    get() = when (this) {
        UpdateVerdict.Stops -> R.string.mac_update_review
        UpdateVerdict.Waits -> R.string.mac_update_after
        UpdateVerdict.Safe, UpdateVerdict.Calm -> R.string.mac_update_update
    }

@get:DrawableRes
private val UpdateVerdict.icon: Int?
    get() = when (this) {
        UpdateVerdict.Safe -> DesignR.drawable.ic_verified_user_fill
        UpdateVerdict.Waits -> DesignR.drawable.ic_schedule_fill
        UpdateVerdict.Stops -> DesignR.drawable.ic_report_fill
        UpdateVerdict.Calm -> null
    }

private val UpdateVerdict.tint: Color
    @Composable get() = when (this) {
        UpdateVerdict.Safe -> LpmTheme.colors.green
        UpdateVerdict.Waits -> LpmTheme.colors.orange
        UpdateVerdict.Stops -> LpmTheme.colors.red
        UpdateVerdict.Calm -> LpmTheme.colors.secondaryLabel
    }

/**
 * Whether now is a good time to update, under the offer: the verdict's mark before its
 * line, both in its color, the mark on the first line.
 */
@Composable
internal fun VerdictLine(verdict: UpdateVerdict, line: String) {
    val style = LpmTheme.typography.caption1
    val tint = verdict.tint
    val (lineHeight, iconSize) = with(LocalDensity.current) {
        style.lineHeight.toDp() to style.fontSize.toDp()
    }
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        verdict.icon?.let { icon ->
            Box(Modifier.height(lineHeight), contentAlignment = Alignment.Center) {
                Icon(
                    painter = painterResource(icon),
                    contentDescription = null,
                    tint = tint,
                    modifier = Modifier.size(iconSize)
                )
            }
        }
        Text(
            text = line,
            style = style,
            color = tint,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
    }
}
