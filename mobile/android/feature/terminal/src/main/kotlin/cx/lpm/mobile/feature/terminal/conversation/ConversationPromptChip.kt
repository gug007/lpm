package cx.lpm.mobile.feature.terminal.conversation

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PromptChip

/** The desktop's chip colours (globals.css), lighter on a [dark] screen to read. */
internal fun PromptChip.Hue.color(dark: Boolean): Color {
    val base = when (this) {
        PromptChip.Hue.Place -> Color(0xFF4F46E5)
        PromptChip.Hue.Git -> Color(0xFFEA580C)
        PromptChip.Hue.Output -> Color(0xFF0D9488)
        PromptChip.Hue.Sky -> Color(0xFF0284C7)
    }
    if (!dark) return base
    fun lift(c: Float) = c * (1 - DARK_LIFT) + DARK_LIFT
    return Color(lift(base.red), lift(base.green), lift(base.blue))
}

private const val DARK_LIFT = 0.45f

@get:DrawableRes
internal val PromptChip.Kind.icon: Int
    get() = when (this) {
        PromptChip.Kind.Terminal -> DesignR.drawable.ic_terminal
        PromptChip.Kind.Service -> DesignR.drawable.ic_receipt_long
        PromptChip.Kind.Diff -> DesignR.drawable.ic_exposure
        PromptChip.Kind.Commit -> DesignR.drawable.ic_adjust
        PromptChip.Kind.Pr -> DesignR.drawable.ic_merge
        PromptChip.Kind.Issue -> DesignR.drawable.ic_circle_circle
        PromptChip.Kind.Note -> DesignR.drawable.ic_article
        PromptChip.Kind.File -> DesignR.drawable.ic_description
        PromptChip.Kind.Folder -> DesignR.drawable.ic_folder
    }

/**
 * A captured block in a sent prompt, folded back into the chip the composer drew;
 * tapped, it shows what went to the agent.
 */
@Composable
internal fun ConversationPromptChip(chip: PromptChip, modifier: Modifier = Modifier) {
    var open by remember { mutableStateOf(false) }
    val colors = LpmTheme.colors
    val hue = chip.hue.color(colors.isDark)
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val style = LpmTheme.typography.footnote
    Row(
        modifier
            .clickableTarget(target, interaction, enabled = true, Role.Button, { open = true })
            .clearAndSetSemantics { contentDescription = "${chip.noun} ${chip.label}" }
            .alpha(if (pressed) 0.3f else 1f)
            .background(hue.copy(alpha = 0.14f), RoundedCornerShape(8.dp))
            .padding(start = 3.dp, end = 9.dp, top = 3.dp, bottom = 3.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            Modifier
                .size(18.dp)
                .background(colors.systemBackground, RoundedCornerShape(5.dp)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(chip.kind.icon),
                contentDescription = null,
                tint = hue,
                modifier = Modifier.size(14.dp)
            )
        }
        Text(
            text = chip.label,
            style = style.copy(fontWeight = FontWeight.Medium),
            color = hue,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        val detail = chip.detail
        if (!detail.isNullOrEmpty()) {
            Text(
                text = detail,
                style = style,
                color = hue.copy(alpha = 0.7f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false)
            )
        }
    }
    if (open) ConversationPromptChipCard(chip, onDismiss = { open = false })
}
