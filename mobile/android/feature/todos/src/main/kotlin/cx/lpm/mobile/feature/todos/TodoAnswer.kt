package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TodoResult

/**
 * The last answer of a to-do's agent, its start until "Show more" opens the rest (iOS
 * `TodoAnswer`).
 */
@Composable
internal fun TodoAnswer(text: String, modifier: Modifier = Modifier) {
    var whole by rememberSaveable { mutableStateOf(false) }
    val long = TodoResult.isLong(text)
    val folded = (FoldedHeight.value * LocalDensity.current.fontScale).dp
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (long && !whole) {
            Box(Modifier.height(folded).clipToBounds().fadedOut()) {
                MarkdownText(
                    text,
                    Modifier.wrapContentHeight(Alignment.Top, unbounded = true),
                    labels = true
                )
            }
        } else {
            MarkdownText(text, labels = true)
        }
        if (long) {
            LinkButton(
                text = stringResource(
                    if (whole) R.string.todo_answer_less else R.string.todo_answer_more
                ),
                onClick = { whole = !whole },
                textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium)
            )
        }
    }
}

/** Fades into the card over its last third, where the rest is cut. */
private fun Modifier.fadedOut(): Modifier =
    graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
        drawContent()
        drawRect(
            Brush.verticalGradient(FADE_FROM to Color.Black, 1f to Color.Transparent),
            blendMode = BlendMode.DstIn
        )
    }

private val FoldedHeight = 160.dp
private const val FADE_FROM = 0.7f
