package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.component.glass
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * Back to the end of a list the reader scrolled up from, with how many entries came
 * in since they left it.
 */
@Composable
internal fun JumpToEndButton(count: Int, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val label = stringResource(R.string.conversation_jump)
    val new = if (count > 0) {
        pluralStringResource(R.plurals.conversation_new_count, count, count)
    } else {
        ""
    }
    Row(
        modifier = modifier
            .padding(4.dp)
            .clickableTarget(
                target,
                interaction,
                enabled = true,
                role = Role.Button,
                onClick = onClick
            )
            .clearAndSetSemantics {
                contentDescription = label
                stateDescription = new
            }
            .glass(CircleShape, colors, pressed = pressed)
            .border(1.dp, colors.label.copy(alpha = 0.08f), CircleShape)
            .defaultMinSize(minWidth = 36.dp, minHeight = 36.dp)
            .padding(horizontal = if (count > 0) 13.dp else 0.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_arrow_downward),
            contentDescription = null,
            tint = colors.label,
            modifier = Modifier.size(16.dp)
        )
        if (count > 0) {
            Text(
                text = new,
                style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
        }
    }
}
