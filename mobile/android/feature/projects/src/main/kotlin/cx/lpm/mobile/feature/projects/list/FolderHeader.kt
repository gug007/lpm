package cx.lpm.mobile.feature.projects.list

import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ListLeadingSlot
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.ui.SymbolGlyph

/**
 * A sidebar folder: a chevron that opens or shuts it, its name and how many it holds.
 * Shut, a second line says what the agents inside need ([rollup]).
 */
@Composable
fun FolderHeader(
    name: String,
    count: Int,
    expanded: Boolean,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier,
    rollup: FolderRollup = FolderRollup(),
    onLongPress: (() -> Unit)? = null
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.body.copy(fontWeight = FontWeight.Medium)
    val speaks = !expanded && !rollup.isEmpty
    val nameLine = with(LocalDensity.current) { style.lineHeight.toDp() }
    ListRow(
        modifier = modifier
            .combinedClickable(
                interactionSource = interaction,
                indication = null,
                role = Role.Button,
                onLongClick = onLongPress,
                onClick = onToggle
            )
            .background(if (pressed) colors.gray4 else Color.Transparent),
        leading = {
            Box(Modifier.height(nameLine), contentAlignment = Alignment.Center) {
                SymbolGlyph(
                    painter = painterResource(
                        if (expanded) {
                            R.drawable.ic_keyboard_arrow_down
                        } else {
                            R.drawable.ic_chevron_right
                        }
                    ),
                    size = 18.dp,
                    bounds = DpSize(12.dp, 12.dp),
                    tint = colors.secondaryLabel
                )
            }
        },
        leadingSlot = FolderSlot,
        trailing = {
            Box(Modifier.height(nameLine), contentAlignment = Alignment.Center) {
                Text(
                    text = count.toString(),
                    style = LpmTheme.typography.caption1,
                    color = colors.secondaryLabel
                )
            }
        },
        verticalAlignment = if (speaks) Alignment.Top else Alignment.CenterVertically
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(text = name, style = style, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (speaks) FolderRollupLine(rollup)
        }
    }
}

private val FolderSlot = ListLeadingSlot(width = 12.dp, spacing = 8.dp)
