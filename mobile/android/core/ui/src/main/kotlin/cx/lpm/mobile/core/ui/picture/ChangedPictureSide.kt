package cx.lpm.mobile.core.ui.picture

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.R

internal val PictureHeight = 200.dp

/** One version of a changed picture over what it is and how big. */
@Composable
internal fun ChangedPictureSide(
    version: PictureVersion,
    name: String,
    label: String,
    tone: Color,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    Column(
        modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        BoxWithConstraints(
            Modifier.fillMaxWidth().height(PictureHeight),
            contentAlignment = Alignment.Center
        ) {
            when (version) {
                PictureVersion.Loading -> ActivityIndicator(size = ActivityIndicatorSize.Small)

                is PictureVersion.Shown -> {
                    val box = Size(maxWidth.value, maxHeight.value)
                    val size = PictureSizes.of(version.pixels, version.pixels, box).stage
                    Image(
                        bitmap = version.image,
                        contentDescription = label,
                        contentScale = ContentScale.FillBounds,
                        modifier = Modifier
                            .size(size.width.dp, size.height.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .pictureGround(colors.secondarySystemBackground, colors.systemFill)
                    )
                }

                PictureVersion.Absent -> SideNote(stringResource(R.string.ui_picture_none))

                is PictureVersion.Failed -> SideNote(
                    version.message ?: stringResource(R.string.ui_picture_unreadable, name)
                )
            }
        }
        ChangedPictureCaption(label, tone, version as? PictureVersion.Shown)
    }
}

@Composable
private fun SideNote(text: String) {
    Text(
        text,
        style = LpmTheme.typography.footnote,
        color = LpmTheme.colors.secondaryLabel,
        textAlign = TextAlign.Center
    )
}
