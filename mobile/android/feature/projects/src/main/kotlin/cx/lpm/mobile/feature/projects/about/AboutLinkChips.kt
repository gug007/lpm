package cx.lpm.mobile.feature.projects.about

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AboutLink
import cx.lpm.mobile.feature.projects.R

private const val TYPING_REST_MS = 600L

/** The links an About holds as it's typed, as dashed chips that open them. */
@Composable
fun AboutLinkChips(links: List<AboutLink>, modifier: Modifier = Modifier) {
    val uri = LocalUriHandler.current
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.caption1
    Row(
        modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = pluralStringResource(R.plurals.about_link_count, links.size, links.size),
            style = style,
            color = colors.secondaryLabel
        )
        links.forEach { link ->
            val label = stringResource(R.string.about_open_link, link.what)
            val border = colors.secondaryLabel.copy(alpha = 0.5f)
            Row(
                Modifier
                    .clip(RoundedCornerShape(6.dp))
                    .clickable(role = Role.Button) { runCatching { uri.openUri(link.url) } }
                    .clearAndSetSemantics { contentDescription = label }
                    .drawBehind {
                        val dash = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 2.dp.toPx()))
                        drawRoundRect(
                            color = border,
                            style = Stroke(width = 1.dp.toPx(), pathEffect = dash),
                            cornerRadius = CornerRadius(6.dp.toPx())
                        )
                    }
                    .padding(horizontal = 6.dp, vertical = 3.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                LinkIconView(link, size = 12.dp, waitMillis = TYPING_REST_MS)
                Text(
                    text = link.name,
                    style = style,
                    color = colors.label,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}
