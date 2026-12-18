package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role

/** A button-role click with no ripple: iOS controls dim or highlight instead. */
fun Modifier.clickableNoIndication(
    onClick: () -> Unit,
    enabled: Boolean = true,
    role: Role = Role.Button,
    onClickLabel: String? = null
): Modifier = clickable(
    interactionSource = null,
    indication = null,
    enabled = enabled,
    onClickLabel = onClickLabel,
    role = role,
    onClick = onClick
)

/** [clickableNoIndication] that also answers a long press, when there's [onLongClick]. */
fun Modifier.clickableNoIndication(
    onClick: () -> Unit,
    onLongClick: (() -> Unit)?,
    role: Role = Role.Button
): Modifier = if (onLongClick == null) {
    clickableNoIndication(onClick = onClick, role = role)
} else {
    combinedClickable(
        interactionSource = null,
        indication = null,
        role = role,
        onLongClick = onLongClick,
        onClick = onClick
    )
}
