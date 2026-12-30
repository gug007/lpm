package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * A row whose tap opens [menu] over its value: the title, then the [value] in gray with the
 * up-down chevrons. A value wider than [valueMaxWidth] is cut.
 */
@Composable
fun MenuPickerRow(
    title: String,
    value: String,
    modifier: Modifier = Modifier,
    valueIcon: Painter? = null,
    valueMaxWidth: Dp = Dp.Unspecified,
    menu: @Composable ColumnScope.() -> Unit
) {
    var open by remember { mutableStateOf(false) }
    val colors = LpmTheme.colors
    ListRow(
        modifier = modifier,
        onClick = { open = true },
        trailing = {
            Box {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (valueIcon != null) {
                        Glyph(
                            painter = valueIcon,
                            contentDescription = null,
                            size = 24.dp,
                            bounds = DpSize(14.dp, 22.dp),
                            tint = colors.secondaryLabel
                        )
                        Spacer(Modifier.width(4.dp))
                    }
                    Text(
                        text = value,
                        style = LpmTheme.typography.body,
                        color = colors.secondaryLabel,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.widthIn(max = valueMaxWidth)
                    )
                    Spacer(Modifier.width(6.dp))
                    Glyph(
                        painter = painterResource(R.drawable.ic_unfold_more),
                        contentDescription = null,
                        size = 18.dp,
                        bounds = DpSize(7.dp, 13.dp),
                        tint = colors.secondaryLabel
                    )
                }
                ContextMenu(
                    expanded = open,
                    onDismissRequest = { open = false },
                    content = menu
                )
            }
        }
    ) {
        Text(
            text = title,
            style = LpmTheme.typography.body,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
