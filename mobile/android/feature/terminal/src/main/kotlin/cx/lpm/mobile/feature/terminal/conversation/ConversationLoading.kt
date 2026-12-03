package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

private val STEPS = listOf(1f, 1f, 0.8f)
private val LINES = listOf(0.94f, 0.88f, 0.56f)

/**
 * The shape of a conversation at the bottom of the screen, until the Mac sends it: a
 * prompt, a card of steps and the start of an answer.
 */
@Composable
internal fun ConversationLoading(modifier: Modifier = Modifier) {
    val spoken = stringResource(R.string.conversation_loading)
    Column(
        modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = spoken },
        verticalArrangement = Arrangement.spacedBy(ROW_GAP)
    ) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) {
            Bar(0.62f, height = 34.dp, radius = 18.dp, fill = 0.09f)
        }
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            STEPS.forEach { Bar(it, height = 32.dp, radius = 8.dp, fill = 0.05f) }
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            LINES.forEach { Bar(it, height = 12.dp, radius = 6.dp, fill = 0.09f) }
        }
    }
}

@Composable
private fun Bar(share: Float, height: Dp, radius: Dp, fill: Float) {
    Box(
        Modifier
            .fillMaxWidth(share)
            .height(height)
            .background(LpmTheme.colors.label.copy(alpha = fill), RoundedCornerShape(radius))
    )
}
