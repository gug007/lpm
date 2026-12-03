package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * The agent's context was compacted: it goes on from a summary of what's above. The
 * newest one ends in how much of the window is left now ([meter]), which opens the
 * meter's card.
 */
@Composable
internal fun ConversationCompacted(
    modifier: Modifier = Modifier,
    meter: ConversationMeterState? = null,
    actions: ConversationActions = ConversationActions()
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.caption1.copy(fontSize = 12.5.sp, lineHeight = 17.sp)
    val text = buildAnnotatedString {
        withStyle(SpanStyle(color = colors.label, fontWeight = FontWeight.Bold)) {
            append(stringResource(R.string.conversation_compacted))
        }
        append(" ")
        append(stringResource(R.string.conversation_compacted_detail))
    }
    Row(
        modifier
            .fillMaxWidth()
            .background(colors.blue.copy(alpha = 0.09f), RoundedCornerShape(10.dp))
            .padding(vertical = 9.dp, horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            Modifier.weight(1f).semantics(mergeDescendants = true) {},
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_compress),
                contentDescription = null,
                tint = colors.blue,
                modifier = Modifier.size(16.dp)
            )
            Text(text = text, style = style, color = colors.secondaryLabel)
        }
        val now = meter?.meter
        val weeklyUsed = meter?.weeklyUsed
        if (now != null) {
            var showsCard by remember { mutableStateOf(false) }
            Box {
                Text(
                    text = stringResource(R.string.conversation_context_left_now, now.usage.left),
                    modifier = Modifier.clickable(role = Role.Button) { showsCard = true },
                    style = style.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.blue,
                    maxLines = 1
                )
                if (showsCard) {
                    ConversationContextPopup(
                        meter = now,
                        weeklyUsed = weeklyUsed,
                        onAppear = actions.onContextCard,
                        onDismiss = { showsCard = false }
                    )
                }
            }
        }
    }
}
