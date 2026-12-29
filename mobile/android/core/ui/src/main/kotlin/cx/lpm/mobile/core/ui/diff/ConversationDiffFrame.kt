package cx.lpm.mobile.core.ui.diff

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LocalCodeWrap

/**
 * A diff's lines one under the other, each on one line and scrolling sideways together, or
 * going on under their own code once the reader picked Wrap ([LocalCodeWrap]).
 */
@Composable
fun ConversationDiffFrame(
    modifier: Modifier = Modifier,
    lines: @Composable (wrap: Boolean) -> Unit
) {
    val wrap = LocalCodeWrap.current?.on == true
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val visible = maxWidth
        SelectionContainer {
            Column(
                if (wrap) {
                    Modifier.padding(vertical = 4.dp)
                } else {
                    Modifier
                        .horizontalScroll(rememberScrollState())
                        .padding(vertical = 4.dp)
                        // At least the visible width, so a row's tint reaches the edge when
                        // every line is shorter than it.
                        .widthIn(min = visible)
                        .width(IntrinsicSize.Max)
                }
            ) { lines(wrap) }
        }
    }
}
