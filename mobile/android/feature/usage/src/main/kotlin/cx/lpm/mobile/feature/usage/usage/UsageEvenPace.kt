package cx.lpm.mobile.feature.usage.usage

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.usage.R

/**
 * What the mark on a meter's bar means, drawn beside the limit's name: the share even use
 * would have taken by now. Where the words don't fit, the number stands alone. The meter
 * reads it out with the rest.
 */
@Composable
internal fun UsageEvenPace(percent: Long, dim: Boolean, modifier: Modifier = Modifier) {
    val style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum")
    val color = LpmTheme.colors.secondaryLabel
    Layout(
        content = {
            Box(
                Modifier
                    .alpha(if (dim) 0.4f else 1f)
                    .size(2.dp, 11.dp)
                    .background(LpmTheme.colors.label, CircleShape)
            )
            Text(
                stringResource(R.string.usage_even_pace, percent),
                style = style,
                color = color,
                maxLines = 1
            )
            Text("$percent%", style = style, color = color, maxLines = 1)
        },
        modifier = modifier
    ) { (mark, words, number), constraints ->
        val gap = 6.dp.roundToPx()
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val bar = mark.measure(loose)
        val fits = bar.width + gap + words.maxIntrinsicWidth(constraints.maxHeight) <=
            constraints.maxWidth
        val text = (if (fits) words else number).measure(loose)
        val height = maxOf(bar.height, text.height)
        layout(bar.width + gap + text.width, height) {
            bar.placeRelative(0, (height - bar.height) / 2)
            text.placeRelative(bar.width + gap, (height - text.height) / 2)
        }
    }
}
