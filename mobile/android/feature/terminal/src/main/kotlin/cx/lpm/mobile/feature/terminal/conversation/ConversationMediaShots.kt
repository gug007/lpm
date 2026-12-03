package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationMedia

private const val HEIGHT = 160f

/**
 * Pictures an answer names (a screenshot the agent took), small under its words, each
 * in its own shape. A tap opens the file.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ConversationMediaShots(
    media: List<ConversationMedia>,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val shape = RoundedCornerShape(10.dp)
    FlowRow(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        media.forEach { shot ->
            val width = (HEIGHT * (shot.aspect ?: (3f / 4f))).coerceIn(90f, 300f)
            ConversationMediaPictureView(
                path = shot.path,
                actions = actions,
                small = true,
                opens = shot,
                modifier = Modifier
                    .size(width = width.dp, height = HEIGHT.dp)
                    .clip(shape)
                    .border(1.dp, LpmTheme.colors.label.copy(alpha = 0.1f), shape)
            )
        }
    }
}
