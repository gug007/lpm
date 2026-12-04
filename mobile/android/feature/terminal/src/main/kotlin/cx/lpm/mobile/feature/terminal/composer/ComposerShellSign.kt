package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.ActionTint
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

private val Pink = checkNotNull(ActionTint.of("pink"))
private val SignInset = 10.dp

/** The desktop's `--accent-pink`, which marks a message the agent runs as a shell command. */
internal val shellAccent: Color
    @Composable @ReadOnlyComposable
    get() = Pink.accent(LpmTheme.colors.isDark)

@Composable
private fun signStyle(): TextStyle =
    LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold)

@Composable
private fun signText(): String = "! " + stringResource(R.string.composer_shell_command)

/** How wide [ComposerShellSign] draws, so the field's text keeps clear of it. */
@Composable
internal fun shellSignWidth(measurer: TextMeasurer): Dp {
    val text = signText()
    val style = signStyle()
    val width = remember(measurer, text, style) { measurer.measure(text, style).size.width }
    return with(LocalDensity.current) { width.toDp() } + SignInset * 2
}

/**
 * Over a message that starts with "!", what the agent will do with it: run it as a
 * shell command, as its own prompt says once the "!" is typed (the desktop's
 * ComposerShellSign).
 */
@Composable
internal fun ComposerShellSign(modifier: Modifier = Modifier) {
    val isDark = LpmTheme.colors.isDark
    val name = stringResource(R.string.composer_shell_command)
    Text(
        text = signText(),
        modifier = modifier
            .clearAndSetSemantics {
                contentDescription = name
                liveRegion = LiveRegionMode.Polite
            }
            .background(Pink.accent(isDark).copy(alpha = 0.14f), CircleShape)
            .border(1.dp, Pink.accent(isDark).copy(alpha = 0.45f), CircleShape)
            .padding(horizontal = SignInset, vertical = 4.dp),
        style = signStyle(),
        color = Pink.text(isDark),
        maxLines = 1
    )
}
