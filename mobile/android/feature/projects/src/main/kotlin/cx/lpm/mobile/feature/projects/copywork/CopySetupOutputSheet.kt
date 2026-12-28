package cx.lpm.mobile.feature.projects.copywork

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.ansiText
import cx.lpm.mobile.feature.projects.R

/** What a copy's setup prints, as it prints it. Always dark, like a terminal. */
@Composable
internal fun CopySetupOutputSheet(
    state: CopyWorkUiState,
    onRead: () -> Unit,
    onStopReading: () -> Unit,
    onDismiss: () -> Unit
) {
    val read by rememberUpdatedState(onRead)
    val stopReading by rememberUpdatedState(onStopReading)
    LaunchedEffect(state.ready) { if (state.ready) read() }
    DisposableEffect(Unit) { onDispose { stopReading() } }
    val sheet = rememberModalSheetState()
    LpmTheme(darkTheme = true) {
        ModalSheet(
            onDismissRequest = onDismiss,
            fullHeight = false,
            state = sheet,
            floating = true,
            plain = true
        ) {
            Column(Modifier.fillMaxHeight(MEDIUM_DETENT)) {
                LpmTopBar(
                    title = stringResource(R.string.copy_setup_output_title),
                    modifier = Modifier.padding(top = 16.dp, bottom = 4.dp),
                    windowInsets = WindowInsets(0),
                    leading = {
                        GlassCapsuleButton(
                            text = stringResource(R.string.logs_close),
                            onClick = { sheet.dismiss(onDismiss) }
                        )
                    }
                )
                SetupOutput(state.output, Modifier.weight(1f))
                if (state.isOver) {
                    Text(
                        stringResource(R.string.copy_setup_over),
                        style = LpmTheme.typography.footnote,
                        color = LpmTheme.colors.secondaryLabel,
                        textAlign = TextAlign.Center,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(12.dp)
                    )
                }
            }
        }
    }
}

/** Kept scrolled to its end as it grows. */
@Composable
private fun SetupOutput(output: String, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    if (output.isEmpty()) {
        Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(
                stringResource(R.string.copy_setup_nothing_printed),
                style = LpmTheme.typography.body,
                color = colors.secondaryLabel
            )
        }
        return
    }
    val scroll = rememberScrollState()
    LaunchedEffect(output, scroll.maxValue) { scroll.scrollTo(scroll.maxValue) }
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.BottomStart) {
        SelectionContainer(
            Modifier
                .fillMaxWidth()
                .verticalScroll(scroll)
                .padding(16.dp)
        ) {
            Text(
                text = remember(output, colors) { ansiText(output, colors) },
                style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace)
            )
        }
    }
}

/** iOS opens it at the medium detent. */
private const val MEDIUM_DETENT = 0.55f
