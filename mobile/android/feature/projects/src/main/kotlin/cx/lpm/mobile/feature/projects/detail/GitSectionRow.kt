package cx.lpm.mobile.feature.projects.detail

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.movableContentOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.ListLeadingSlot
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.designsystem.theme.isLargeText

/**
 * A full-width row: [leading] icon, [title], what's on the right, and a chevron, opening
 * [onOpen]. It reads as one line, the title then [trailingSpoken], or what's on the right
 * when that is null. At the largest text sizes the value goes under the title, each on
 * lines of its own, so neither is cut short.
 */
@Composable
internal fun GitSectionRow(
    title: String,
    onOpen: () -> Unit,
    leading: @Composable () -> Unit,
    trailingSpoken: String? = null,
    monospaced: Boolean = false,
    enabled: Boolean = true,
    trailing: @Composable RowScope.() -> Unit
) {
    val spoken = trailingSpoken?.let { value ->
        listOf(title, value).filter { it.isNotEmpty() }.joinToString(", ")
    }
    val dimmed = if (enabled) Modifier else Modifier.alpha(DISABLED_ALPHA)
    val color = LpmTheme.colors.label
    val body = LpmTheme.typography.body
    val style = if (monospaced) body.copy(fontFamily = FontFamily.Monospace) else body
    val stacked = isLargeText()
    val value = remember(trailing) {
        movableContentOf { Row(verticalAlignment = Alignment.CenterVertically) { trailing() } }
    }
    ListRow(
        modifier = if (spoken == null) {
            Modifier
        } else {
            Modifier.clearAndSetSemantics {
                contentDescription = spoken
                role = Role.Button
                onClick {
                    onOpen()
                    true
                }
            }
        },
        onClick = onOpen,
        enabled = enabled,
        leading = { Box(dimmed) { leading() } },
        leadingSlot = GitLeadingSlot,
        verticalPadding = 4.dp,
        trailing = {
            Spacer(Modifier.width(12.dp))
            Box(dimmed) { DisclosureChevron() }
        }
    ) {
        if (stacked) {
            Column(
                Modifier.weight(1f).then(dimmed),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(text = title, style = style, color = color, maxLines = 3)
                value()
            }
        } else {
            Text(
                text = title,
                style = style,
                color = color,
                maxLines = 1,
                overflow = TextOverflow.MiddleEllipsis,
                modifier = Modifier.weight(1f).then(dimmed)
            )
            Spacer(Modifier.width(8.dp))
            Box(dimmed) { value() }
        }
    }
}

@Composable
internal fun GitRowText(text: String, color: Color = LpmTheme.colors.secondaryLabel) {
    Text(
        text = text,
        style = LpmTheme.typography.subheadline.copy(fontFeatureSettings = "tnum"),
        color = color,
        maxLines = 1
    )
}

@Composable
internal fun GitRowIcon(drawable: Int) {
    Icon(
        painter = painterResource(drawable),
        contentDescription = null,
        tint = LpmTheme.colors.secondaryLabel,
        modifier = Modifier.size(GitRowIconSize)
    )
}

internal val GitRowIconSize = 22.dp
private const val DISABLED_ALPHA = 0.5f
private val GitLeadingSlot = ListLeadingSlot(width = 24.dp, spacing = 12.dp)
