package cx.lpm.mobile.core.ui.diff

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalViewConfiguration
import androidx.compose.ui.platform.ViewConfiguration
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * One line of a diff that takes notes, wrapped to the screen (iOS `DiffLineRow`): its
 * number on the deeper tint, its +/- marker and code. A line with your note on it is
 * marked at its edge. [hint] says what a tap does.
 */
@Composable
fun DiffLineRow(
    line: DiffCodeLine,
    colors: DiffColors,
    noted: Boolean,
    hint: String,
    onClick: (() -> Unit)?,
    modifier: Modifier = Modifier
) {
    val theme = LpmTheme.colors
    val code = remember(line, colors) { diffCodeText(line, colors) }
    var row = modifier
        .fillMaxWidth()
        .height(IntrinsicSize.Min)
        .background(colors.row(line.kind) ?: Color.Transparent)
    if (onClick != null) {
        row = row.clickableNoIndication(onClick = onClick, onClickLabel = hint)
    }
    CompositionLocalProvider(LocalViewConfiguration provides exactTouch()) {
        Row(row) {
            Text(
                text = line.number,
                style = DiffCodeStyle,
                color = if (noted) Color.White else colors.gutterText,
                softWrap = false,
                modifier = Modifier
                    .fillMaxHeight()
                    .background(if (noted) theme.tint else colors.gutter(line.kind))
            )
            Text(
                text = line.kind.marker,
                style = DiffCodeStyle,
                color = colors.label,
                softWrap = false
            )
            Text(
                text = code,
                style = DiffCodeStyle,
                color = colors.label,
                modifier = Modifier
                    .weight(1f)
                    .padding(end = 12.dp)
            )
        }
    }
}

/**
 * A line is shorter than the 48 dp a tap target is grown to, so lines would cover one
 * another: TalkBack leaves the covered ones out, and no note could go on them.
 */
@Composable
private fun exactTouch(): ViewConfiguration {
    val current = LocalViewConfiguration.current
    return remember(current) {
        object : ViewConfiguration by current {
            override val minimumTouchTargetSize = DpSize.Zero
        }
    }
}
