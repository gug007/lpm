package cx.lpm.mobile.core.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

private val ButtonShape = RoundedCornerShape(7.dp)

internal enum class McpFormLook { Plain, Amber, Quiet }

@Composable
internal fun McpFormMore(label: String, enabled: Boolean, onClick: () -> Unit) {
    Text(
        label,
        modifier = Modifier.clickableTarget(
            remember { TouchTarget() },
            remember { MutableInteractionSource() },
            enabled,
            Role.Button,
            onClick
        ),
        style = LpmTheme.typography.caption1,
        color = LpmTheme.colors.secondaryLabel
    )
}

@Composable
internal fun McpFormButton(
    label: String,
    enabled: Boolean,
    look: McpFormLook = McpFormLook.Plain,
    @DrawableRes icon: Int? = null,
    picked: Boolean? = null,
    onClick: () -> Unit
) {
    val colors = LpmTheme.colors
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val (fill, ink) = when (look) {
        McpFormLook.Amber -> colors.orange.copy(alpha = 0.2f) to colors.orange
        McpFormLook.Quiet -> Color.Transparent to colors.secondaryLabel
        McpFormLook.Plain -> colors.label.copy(alpha = 0.07f) to colors.label
    }
    Row(
        modifier = Modifier
            .clickableTarget(remember { TouchTarget() }, interaction, enabled, Role.Button, onClick)
            .semantics { if (picked != null) selected = picked }
            .alpha(
                when {
                    !enabled -> 0.45f
                    pressed -> 0.7f
                    else -> 1f
                }
            )
            .background(fill, ButtonShape)
            .heightIn(min = 32.dp)
            .padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (icon != null) {
            Icon(
                painterResource(icon),
                contentDescription = null,
                tint = ink,
                modifier = Modifier.size(14.dp)
            )
        }
        Text(
            label,
            color = ink,
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium)
        )
    }
}
