package cx.lpm.mobile.wear.ui

import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.TransformingLazyColumnItemScope
import androidx.wear.compose.foundation.lazy.TransformingLazyColumnScope
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.ListHeaderDefaults
import androidx.wear.compose.material3.ScreenScaffold
import kotlin.math.roundToInt

/**
 * A screen's list on a round watch. Google Play turns down an app whose buttons or text run
 * past the screen's curve, so every item takes [edgeScaled] and holds one row.
 */
@Composable
fun RoundList(
    modifier: Modifier = Modifier,
    edgeButton: (@Composable BoxScope.() -> Unit)? = null,
    content: TransformingLazyColumnScope.() -> Unit
) {
    val state = rememberTransformingLazyColumnState()
    val side = (LocalConfiguration.current.screenWidthDp * RoundFit.SIDE).dp
    val padding = PaddingValues(
        start = side,
        top = ListHeaderDefaults.minimumTopListContentPadding,
        end = side,
        bottom = ButtonDefaults.minimumVerticalListContentPadding
    )
    val list: @Composable BoxScope.(PaddingValues) -> Unit = { inner ->
        TransformingLazyColumn(state = state, contentPadding = inner, content = content)
    }
    if (edgeButton == null) {
        ScreenScaffold(state, modifier, contentPadding = padding, content = list)
    } else {
        ScreenScaffold(state, edgeButton, modifier, contentPadding = padding, content = list)
    }
}

/**
 * Shrinks an item of a [RoundList] as it nears the top or bottom of the screen, by as much
 * as the circle asks. [width] is how much of a full row its content takes: centered words
 * need less room than a button.
 */
fun Modifier.edgeScaled(scope: TransformingLazyColumnItemScope, width: Float = 1f): Modifier =
    with(scope) {
        transformedHeight { height, progress ->
            val scale =
                RoundFit.scale(progress.topOffsetFraction, progress.bottomOffsetFraction, width)
            (height * scale).roundToInt()
        }.graphicsLayer {
            val progress = scrollProgress
            if (progress.isUnspecified) return@graphicsLayer
            val top = progress.topOffsetFraction
            val bottom = progress.bottomOffsetFraction
            val scale = RoundFit.scale(top, bottom, width)
            scaleX = scale
            scaleY = scale
            alpha = RoundFit.alpha(top, bottom, width)
            transformOrigin = TransformOrigin(0.5f, 0f)
        }
    }

/** The [edgeScaled] width of a title: a few centered words. */
const val TITLE_WIDTH = 0.65f
