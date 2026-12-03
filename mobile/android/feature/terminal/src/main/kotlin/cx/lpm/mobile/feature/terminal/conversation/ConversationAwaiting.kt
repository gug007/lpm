package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.Shimmer
import cx.lpm.mobile.core.designsystem.component.SkeletonBar

private val SHARES = listOf(0.74f, 0.58f, 0.36f)

/**
 * Where the agent's answer to the newest prompt will land, until it writes one (iOS
 * `ConversationAwaiting`).
 */
@Composable
internal fun ConversationAwaiting(modifier: Modifier = Modifier) {
    Shimmer(modifier.padding(top = 4.dp).clearAndSetSemantics {}) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val width = maxWidth
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SHARES.forEach { share -> SkeletonBar(width = width * share, height = 10.dp) }
            }
        }
    }
}
