package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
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
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R

/** A pushed screen's bar: back, the title, and any buttons after it. */
@Composable
internal fun PrTopBar(
    title: String,
    onBack: () -> Unit,
    trailing: (@Composable RowScope.() -> Unit)? = null
) {
    LpmTopBar(
        title = title,
        leading = {
            GlassIconButton(
                icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                contentDescription = stringResource(R.string.back),
                onClick = onBack
            )
        },
        trailing = trailing
    )
}

/** A sheet's bar: the title between its leading and trailing buttons. */
@Composable
internal fun PrSheetBar(
    title: String,
    leading: @Composable RowScope.() -> Unit,
    trailing: (@Composable RowScope.() -> Unit)? = null
) {
    LpmTopBar(
        title = title,
        modifier = Modifier.padding(top = 16.dp),
        windowInsets = WindowInsets(0),
        leading = leading,
        trailing = trailing
    )
}

/** A small spinner where a bar button goes while its work runs. */
@Composable
internal fun PrBarSpinner() {
    Box(Modifier.size(44.dp), contentAlignment = Alignment.Center) {
        ActivityIndicator(size = ActivityIndicatorSize.Small)
    }
}

/** A spinner and what's being waited for (iOS `InlineDiffLoading`). */
@Composable
internal fun PrLoadingRow(text: String, modifier: Modifier = Modifier) {
    Row(
        modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ActivityIndicator(size = ActivityIndicatorSize.Small)
        Text(text, style = LpmTheme.typography.footnote, color = LpmTheme.colors.secondaryLabel)
    }
}

/** Why GitHub's answer didn't come, and Retry (iOS `InlineDiffError`). */
@Composable
internal fun PrErrorRow(message: String, onRetry: () -> Unit, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    Row(
        modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_warning),
            contentDescription = null,
            tint = colors.orange,
            modifier = Modifier.size(18.dp)
        )
        Text(
            message,
            style = LpmTheme.typography.footnote,
            color = colors.secondaryLabel,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f)
        )
        Spacer(Modifier.width(8.dp))
        LinkButton(
            text = stringResource(R.string.pr_retry),
            onClick = onRetry,
            textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
        )
    }
}

/** A gray footnote with its symbol, such as "Binary file" (iOS `InlineNote`). */
@Composable
internal fun PrNoteLine(icon: Int, text: String, modifier: Modifier = Modifier) {
    val color = LpmTheme.colors.secondaryLabel
    Row(
        modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(icon),
            contentDescription = null,
            tint = color,
            modifier = Modifier.size(18.dp)
        )
        Text(text, style = LpmTheme.typography.footnote, color = color)
    }
}

/** A full-screen spinner while the first answer is on its way. */
@Composable
internal fun PrCentered(content: @Composable () -> Unit) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { content() }
}
