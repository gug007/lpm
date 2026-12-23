package cx.lpm.mobile.core.ui.picture

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.R

/**
 * The old picture and the new in one place, with a slider: it moves the line between
 * them, or fades from one to the other.
 */
@Composable
internal fun ChangedPictureLayers(
    before: PictureVersion.Shown,
    after: PictureVersion.Shown,
    way: PictureCompare,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    var at by rememberSaveable { mutableFloatStateOf(0.5f) }
    val swipes = way == PictureCompare.Swipe
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        BoxWithConstraints(
            Modifier.fillMaxWidth().height(PictureHeight),
            contentAlignment = Alignment.Center
        ) {
            val sizes = PictureSizes.of(
                before.pixels,
                after.pixels,
                Size(maxWidth.value, maxHeight.value)
            )
            val stage = Modifier
                .size(sizes.stage.width.dp, sizes.stage.height.dp)
                .clip(RoundedCornerShape(6.dp))
            if (swipes) {
                Box(
                    stage.drawWithContent {
                        drawContent()
                        val x = size.width * at
                        drawLine(colors.tint, Offset(x, 0f), Offset(x, size.height), 2.dp.toPx())
                    }
                ) {
                    Layer(
                        before,
                        sizes.before,
                        stringResource(R.string.ui_picture_before),
                        Modifier.drawWithContent {
                            clipRect(right = size.width * at) { this@drawWithContent.drawContent() }
                        }
                    )
                    Layer(
                        after,
                        sizes.after,
                        stringResource(R.string.ui_picture_after),
                        Modifier.drawWithContent {
                            clipRect(left = size.width * at) { this@drawWithContent.drawContent() }
                        }
                    )
                }
            } else {
                // Added up, two half-faded layers are as solid as one whole.
                Box(
                    stage.graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                ) {
                    Layer(
                        before,
                        sizes.before,
                        stringResource(R.string.ui_picture_before),
                        Modifier.graphicsLayer { alpha = 1 - at }
                    )
                    Layer(
                        after,
                        sizes.after,
                        stringResource(R.string.ui_picture_after),
                        Modifier.graphicsLayer {
                            alpha = at
                            blendMode = BlendMode.Plus
                        }
                    )
                }
            }
        }
        val hint = stringResource(
            if (swipes) R.string.ui_picture_swipe_hint else R.string.ui_picture_fade_hint
        )
        Slider(
            value = at,
            onValueChange = { at = it },
            colors = SliderDefaults.colors(
                thumbColor = colors.tint,
                activeTrackColor = colors.tint,
                inactiveTrackColor = colors.systemFill
            ),
            modifier = Modifier.semantics { contentDescription = hint }
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            ChangedPictureCaption(stringResource(R.string.ui_picture_before), colors.red, before)
            ChangedPictureCaption(stringResource(R.string.ui_picture_after), colors.green, after)
        }
    }
}

@Composable
private fun Layer(
    shown: PictureVersion.Shown,
    size: Size,
    label: String,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Image(
            bitmap = shown.image,
            contentDescription = label,
            contentScale = ContentScale.FillBounds,
            modifier = Modifier
                .size(size.width.dp, size.height.dp)
                .pictureGround(colors.secondarySystemBackground, colors.systemFill)
        )
    }
}
