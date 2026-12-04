package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** A thought's words, opened under its line. */
@Composable
internal fun ConversationThinking(text: String, modifier: Modifier = Modifier) {
    Row(modifier.height(IntrinsicSize.Min).padding(start = 2.dp)) {
        Box(
            Modifier
                .width(2.dp)
                .fillMaxHeight()
                .background(LpmTheme.colors.label.copy(alpha = 0.12f))
        )
        MarkdownText(text, Modifier.padding(start = 10.dp).alpha(0.72f))
    }
}
