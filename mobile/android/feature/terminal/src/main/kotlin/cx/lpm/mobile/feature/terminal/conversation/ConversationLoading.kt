package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.Shimmer
import cx.lpm.mobile.core.designsystem.component.SkeletonBar
import cx.lpm.mobile.feature.terminal.R

private val STEPS = listOf(1f, 1f, 0.8f)
private val LINES = listOf(0.94f, 0.88f, 0.56f)

/**
 * The shape of a conversation at the bottom of the screen, until the Mac sends it: a
 * prompt, a card of steps and the start of an answer (iOS `ConversationLoading`).
 */
@Composable
internal fun ConversationLoading(modifier: Modifier = Modifier) {
    val spoken = stringResource(R.string.conversation_loading)
    Shimmer(
        modifier.fillMaxWidth().waitIn().clearAndSetSemantics { contentDescription = spoken }
    ) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val width = maxWidth
            Column(
                Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(ROW_GAP)
            ) {
                SkeletonBar(width * 0.62f, Modifier.align(Alignment.End), height = 34.dp)
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    STEPS.forEach { SkeletonBar(width * it, height = 32.dp, radius = 8.dp) }
                }
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    LINES.forEach { SkeletonBar(width * it, height = 12.dp) }
                }
            }
        }
    }
}
