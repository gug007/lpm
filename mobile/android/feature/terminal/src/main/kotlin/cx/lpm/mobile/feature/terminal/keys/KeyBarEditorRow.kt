package cx.lpm.mobile.feature.terminal.keys

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.KeyBarKey
import cx.lpm.mobile.feature.terminal.R
import kotlin.math.roundToInt

/** A row of Edit Keys: a red button removes it, and the handle drags it to another place. */
@Composable
internal fun KeyBarEditorRow(
    index: Int,
    spoken: String,
    onRemove: () -> Unit,
    onMove: (from: Int, to: Int) -> Unit,
    modifier: Modifier = Modifier,
    trailing: (@Composable RowScope.() -> Unit)? = null,
    content: @Composable RowScope.() -> Unit
) {
    val colors = LpmTheme.colors
    var drag by remember { mutableFloatStateOf(0f) }
    var height by remember { mutableIntStateOf(1) }
    val delete = stringResource(R.string.keys_delete)
    ListRow(
        modifier = modifier
            .onSizeChanged { height = it.height.coerceAtLeast(1) }
            .offset { IntOffset(0, drag.roundToInt()) }
            .zIndex(if (drag != 0f) 1f else 0f),
        leading = {
            Icon(
                painter = painterResource(DesignR.drawable.ic_do_not_disturb_on_fill),
                contentDescription = null,
                tint = colors.red,
                modifier = Modifier
                    .size(26.dp)
                    .clickable(role = Role.Button, onClick = onRemove)
                    .semantics { contentDescription = "$delete $spoken" }
            )
        },
        trailing = {
            trailing?.invoke(this)
            Spacer(Modifier.width(12.dp))
            Icon(
                painter = painterResource(DesignR.drawable.ic_drag_handle),
                contentDescription = stringResource(R.string.keys_reorder),
                tint = colors.tertiaryLabel,
                modifier = Modifier
                    .size(24.dp)
                    .pointerInput(index) {
                        detectVerticalDragGestures(
                            onDragEnd = {
                                onMove(index, index + (drag / height).roundToInt())
                                drag = 0f
                            },
                            onDragCancel = { drag = 0f }
                        ) { _, dy -> drag += dy }
                    }
            )
        },
        content = content
    )
}

/** A key as the bar draws its cap. */
@Composable
internal fun KeyBarCapPreview(key: KeyBarKey) {
    val colors = LpmTheme.colors
    val icon = key.kind.icon
    val cap = key.cap()
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .background(colors.tertiarySystemFill)
            .defaultMinSize(
                minWidth = if (icon != null &&
                    key.kind.isArrow
                ) {
                    38.dp
                } else {
                    52.dp
                },
                minHeight = 30.dp
            )
            .padding(horizontal = 9.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (cap.isNotEmpty()) {
            Text(
                text = cap,
                style = LpmTheme.typography.footnote.copy(
                    fontWeight = FontWeight.Medium,
                    lineHeight = 15.sp,
                    letterSpacing = 0.sp
                ),
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (icon != null) {
            Icon(
                painterResource(icon),
                contentDescription = null,
                tint = colors.label,
                modifier = Modifier.size(if (key.kind.isArrow) 22.dp else 17.dp)
            )
        }
    }
}
