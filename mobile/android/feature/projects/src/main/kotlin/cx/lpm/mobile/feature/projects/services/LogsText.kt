package cx.lpm.mobile.feature.projects.services

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CrashStart
import cx.lpm.mobile.core.model.LaunchpadOption
import cx.lpm.mobile.feature.projects.R

/**
 * The output, kept at its end as it grows until the reader scrolls up, or why there's
 * none; under a crashed service's, the ways to fix it, with its last error over them.
 */
@Composable
internal fun LogsText(
    state: ServiceLogsUiState,
    scroll: LogScroll,
    onFix: (LaunchpadOption) -> Unit,
    modifier: Modifier = Modifier
) {
    var laidOut by remember { mutableStateOf<TextLayoutResult?>(null) }
    val crash = remember(state.crashed, state.text) {
        if (state.crashed && state.text.isNotEmpty()) CrashStart.offset(state.text) else null
    }
    val over = with(LocalDensity.current) { (Padding - ROOM.dp).roundToPx() }
    LaunchedEffect(state.text, crash, laidOut, scroll.state.maxValue) {
        val text = laidOut?.takeIf { it.layoutInput.text.length == state.text.length }
        val top = if (crash == null || text == null) null else text.lineTop(crash)
        scroll.settle(from = top?.let { it + over })
    }
    Column(
        modifier
            .fillMaxWidth()
            .nestedScroll(scroll.readerMoves)
            .verticalScroll(scroll.state)
    ) {
        LogsOutput(state, onLaidOut = { laidOut = it }, modifier = Modifier.padding(Padding))
        if (state.crashed) ServiceCrashPanel(state, onFix, Modifier.padding(bottom = 20.dp))
    }
}

private fun TextLayoutResult.lineTop(offset: Int): Int =
    getLineTop(getLineForOffset(offset)).toInt()

@Composable
private fun LogsOutput(
    state: ServiceLogsUiState,
    onLaidOut: (TextLayoutResult) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val secondary = colors.secondaryLabel
    val log = remember(state.text, colors.red) { tintedLog(state.text, colors.red) }
    Column(modifier.fillMaxWidth()) {
        when {
            state.text.isEmpty() && state.error != null ->
                Text(state.error, style = LpmTheme.typography.body, color = secondary)

            state.text.isEmpty() -> Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (state.running) ActivityIndicator(size = ActivityIndicatorSize.Small)
                Text(
                    text = stringResource(
                        when {
                            state.running -> R.string.logs_waiting
                            state.ended != null -> R.string.logs_no_output
                            else -> R.string.logs_not_running
                        }
                    ),
                    style = LpmTheme.typography.body,
                    color = secondary
                )
            }

            else -> SelectionContainer {
                Text(
                    text = log,
                    style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
                    onTextLayout = onLaidOut
                )
            }
        }
    }
}

private val Padding = 16.dp

/** Left over the line a crash is read from. */
private const val ROOM = 8
