package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * The agents card's top line is main's, Claude itself, as the terminal lists it above
 * its agents: filled while its chat is the one showing, with what it's at unless the
 * chat says it. At its end,
 * where there's [wide] room, how many agents work and are back, then the time since the
 * first was sent and the arrow that folds the card. A tap on main goes back to its
 * chat; the end folds (iOS `ConversationTrayMain`).
 */
@Composable
internal fun ConversationTrayMain(
    step: String?,
    tally: String,
    since: Long?,
    current: Boolean,
    wide: Boolean,
    onMain: () -> Unit,
    onFold: () -> Unit
) {
    val colors = LpmTheme.colors
    val font = LpmTheme.typography.footnote
    val main = stringResource(R.string.conversation_agents_main)
    val hide = stringResource(R.string.conversation_agents_hide, tally)
    Row(
        Modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min)
            .heightIn(min = 32.dp)
            .background(if (current) colors.label.copy(alpha = 0.08f) else Color.Transparent),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            Modifier
                .weight(1f)
                .fillMaxHeight()
                .clickable(role = Role.Button, onClick = onMain)
                .clearAndSetSemantics {
                    contentDescription = if (step == null) main else "$main: $step"
                    role = Role.Button
                    selected = current
                }
                .padding(start = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                if (current) "●" else "○",
                Modifier.width(12.dp),
                style = font.copy(fontSize = 9.sp),
                color = colors.secondaryLabel,
                textAlign = TextAlign.Center
            )
            Text(
                main,
                style = font.copy(
                    fontWeight = if (current) FontWeight.SemiBold else FontWeight.Normal
                ),
                color = colors.label
            )
            if (step != null) {
                Text(
                    "· $step",
                    Modifier.weight(1f),
                    style = font,
                    color = colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        Row(
            Modifier
                .fillMaxHeight()
                .clickable(role = Role.Button, onClick = onFold)
                .clearAndSetSemantics {
                    contentDescription = hide
                    role = Role.Button
                }
                .padding(start = 8.dp, end = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (wide) Text(tally, style = font, color = colors.secondaryLabel, maxLines = 1)
            since?.let { ConversationStepClock(it) }
            Icon(
                painter = painterResource(DesignR.drawable.ic_keyboard_arrow_down),
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(14.dp)
            )
        }
    }
}
