package cx.lpm.mobile.feature.projects.about

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AboutLink
import cx.lpm.mobile.core.model.IconTone
import kotlinx.coroutines.delay

/**
 * A link's site icon from the Mac, or its letter on the site's color. [waitMillis]
 * holds the ask for a link that may still be being typed: its site changes with each
 * key.
 */
@Composable
fun LinkIconView(
    link: AboutLink,
    modifier: Modifier = Modifier,
    size: Dp = 14.dp,
    waitMillis: Long = 0
) {
    val icons = LocalLinkIcons.current
    LaunchedEffect(link.site) {
        delay(waitMillis)
        icons.request(link)
    }
    val icon = link.site?.let { icons.icons[it] }
    val shape = RoundedCornerShape(size * 0.22f)
    if (icon != null) {
        val colors = LpmTheme.colors
        val look = icon.tone.look(colors.isDark)
        Image(
            bitmap = remember(icon) { icon.bitmap.asImageBitmap() },
            contentDescription = null,
            modifier = modifier
                .size(size)
                .clip(shape)
                .then(
                    if (look == IconTone.Look.Plate) {
                        Modifier.background(colors.label).padding(1.dp)
                    } else {
                        Modifier
                    }
                ),
            contentScale = ContentScale.Fit,
            filterQuality = FilterQuality.High,
            colorFilter = if (look == IconTone.Look.Tint) ColorFilter.tint(colors.label) else null
        )
    } else {
        val colors = LpmTheme.colors
        val tiles =
            listOf(colors.blue, colors.purple, colors.green, colors.orange, colors.cyan, colors.red)
        val fontSize = with(LocalDensity.current) { (size * 0.66f).toSp() }
        Box(
            modifier
                .size(size)
                .clip(shape)
                .background(tiles[link.tileIndex]),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = link.glyph,
                color = Color.White,
                style = TextStyle(
                    fontSize = fontSize,
                    lineHeight = fontSize,
                    fontWeight = FontWeight.Bold,
                    platformStyle = PlatformTextStyle(includeFontPadding = false)
                )
            )
        }
    }
}
