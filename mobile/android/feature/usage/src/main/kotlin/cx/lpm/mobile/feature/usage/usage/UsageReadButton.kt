package cx.lpm.mobile.feature.usage.usage

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.usage.R

/**
 * Asks a Claude account for a fresh reading: small beside the age of one that is getting
 * old, [large] in place of the numbers of one that is.
 */
@Composable
internal fun UsageReadButton(
    reader: UsageReader,
    modifier: Modifier = Modifier,
    large: Boolean = false
) {
    val type = LpmTheme.typography
    val content = if (large) Color.White else LpmTheme.colors.tint
    CapsuleButton(
        stringResource(if (reader.busy) R.string.usage_reading else R.string.usage_read_now),
        onClick = reader.read,
        prominent = large,
        enabled = !reader.busy,
        textStyle = (if (large) type.footnote else type.caption1)
            .copy(fontWeight = FontWeight.SemiBold),
        modifier = modifier,
        leading = {
            if (reader.busy) {
                ActivityIndicator(size = ActivityIndicatorSize.Mini, color = content)
            } else {
                Icon(
                    painterResource(DesignR.drawable.ic_refresh),
                    contentDescription = null,
                    tint = content,
                    modifier = Modifier.size(12.dp)
                )
            }
        }
    )
}
