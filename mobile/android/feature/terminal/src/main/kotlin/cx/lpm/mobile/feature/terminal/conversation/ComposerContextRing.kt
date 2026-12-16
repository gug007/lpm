package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/** The room [ComposerContextRing] takes in the message box, and beside a one-line message. */
internal val GaugeWidth = 60.dp
internal val GaugeRingWidth = 30.dp

/**
 * In the message box while a tab shows its conversation: how much of the agent's context
 * window is left, which the terminal's status line says and the conversation otherwise
 * wouldn't. Its card says the rest. [ringOnly] leaves a message the room of its number.
 */
@Composable
internal fun ComposerContextRing(
    target: ConversationTarget,
    ringOnly: Boolean,
    modifier: Modifier = Modifier,
    viewModel: ConversationMeterViewModel = rememberConversationMeter(target)
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val meter = state.meter ?: return
    var showsCard by remember { mutableStateOf(false) }
    val colors = LpmTheme.colors
    val usage = meter.usage
    val tint = if (usage.isLow) ContextAmber.text(colors.isDark) else colors.secondaryLabel
    val spoken = stringResource(R.string.conversation_context_spoken, usage.left)
    Box(modifier) {
        Row(
            Modifier
                .clip(RoundedCornerShape(8.dp))
                .clickable(role = Role.Button) { showsCard = true }
                .clearAndSetSemantics {
                    contentDescription = spoken
                    role = Role.Button
                    onClick {
                        showsCard = true
                        true
                    }
                }
                .size(width = if (ringOnly) GaugeRingWidth else GaugeWidth, height = 36.dp),
            horizontalArrangement = Arrangement.spacedBy(
                5.dp,
                Alignment.CenterHorizontally
            ),
            verticalAlignment = Alignment.CenterVertically
        ) {
            ContextRing(usage.left, usage.isLow)
            if (!ringOnly) {
                Text(
                    text = stringResource(R.string.conversation_context_percent, usage.left),
                    style = TextStyle(
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        fontFeatureSettings = "tnum"
                    ),
                    color = tint,
                    maxLines = 1,
                    softWrap = false
                )
            }
        }
        if (showsCard) {
            ConversationContextPopup(
                meter = meter,
                weeklyUsed = state.weeklyUsed,
                onAppear = viewModel::loadLimits,
                onDismiss = { showsCard = false }
            )
        }
    }
}
