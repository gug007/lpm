package cx.lpm.mobile.core.ui.picture

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.ByteCount

/** "After" over "512 × 512 · 24 KB". */
@Composable
internal fun ChangedPictureCaption(
    label: String,
    tone: Color,
    shown: PictureVersion.Shown?,
    modifier: Modifier = Modifier
) {
    val caption = LpmTheme.typography.caption1
    Column(
        modifier.semantics(mergeDescendants = true) {},
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Text(
            label,
            style = caption.copy(fontWeight = FontWeight.SemiBold),
            color = tone,
            textAlign = TextAlign.Center
        )
        Text(
            shown?.let { pictureFacts(it.pixels, it.bytes) } ?: " ",
            style = caption.copy(fontFeatureSettings = "tnum"),
            color = LpmTheme.colors.secondaryLabel,
            textAlign = TextAlign.Center
        )
    }
}

internal fun pictureFacts(pixels: Size, bytes: Long): String =
    "${pixels.width.toInt()} × ${pixels.height.toInt()} · ${ByteCount.format(bytes)}"
