package cx.lpm.mobile.feature.mac.signin

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.SecondaryButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.mac.R

/**
 * Deny, and beside it a menu with Never for the site: the project's agents are then
 * turned down without asking (iOS `denyMenu`).
 */
@Composable
internal fun SignInDenyRow(
    site: String,
    canNever: Boolean,
    busy: Boolean,
    onDeny: () -> Unit,
    onNever: () -> Unit
) {
    val colors = LpmTheme.colors
    var open by remember { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth().height(IntrinsicSize.Min),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        SecondaryButton(
            text = stringResource(R.string.signin_deny),
            onClick = onDeny,
            enabled = !busy,
            contentColor = colors.red,
            modifier = Modifier.weight(1f)
        )
        if (canNever) {
            Box {
                Box(
                    Modifier
                        .fillMaxHeight()
                        .width(48.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(colors.secondarySystemFill)
                        .clickable(enabled = !busy, role = Role.Button) { open = true },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        painterResource(DesignR.drawable.ic_keyboard_arrow_down),
                        contentDescription = stringResource(R.string.signin_more_ways_to_deny),
                        tint = colors.red,
                        modifier = Modifier.size(22.dp)
                    )
                }
                ContextMenu(expanded = open, onDismissRequest = { open = false }) {
                    ContextMenuItem(
                        title = stringResource(R.string.signin_deny_this_time),
                        onClick = onDeny
                    )
                    ContextMenuItem(
                        title = stringResource(R.string.signin_never_for, site),
                        subtitle = stringResource(R.string.signin_never_lift),
                        subtitleLines = 2,
                        destructive = true,
                        onClick = onNever
                    )
                }
            }
        }
    }
}
