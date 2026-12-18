package cx.lpm.mobile.feature.speech.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ReadingMode
import cx.lpm.mobile.core.designsystem.component.ReadingPill
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.speech.R

/**
 * "Read aloud" beside a message's copy button; while that message is being read it
 * becomes the "Reading" pill, which stops it. Held, either offers the engine and the
 * speed. [sourceId] tells the reader which message is playing.
 */
@Composable
fun ReadAloudButton(
    sourceId: String,
    title: String,
    subtitle: String,
    markdown: String,
    modifier: Modifier = Modifier,
    session: SessionKey = SessionKey.Live,
    viewModel: SpeechViewModel = hiltViewModel()
) {
    val reading = rememberMessageReading(sourceId, title, subtitle, markdown, session, viewModel)
    ReadAloudToggle(
        mode = reading.mode,
        onClick = reading.toggle,
        modifier = modifier,
        menu = reading.menu
    )
}

/**
 * The speaker, or how the reading goes ([mode]) while the message is read; a long
 * press opens [menu].
 */
@Composable
fun ReadAloudToggle(
    mode: ReadingMode?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    menu: (@Composable ColumnScope.() -> Unit)? = null
) {
    var open by remember { mutableStateOf(false) }
    val hold = menu?.let { { open = true } }
    Box(modifier) {
        if (mode != null) {
            ReadingPill(mode = mode, onClick = onClick, onLongClick = hold)
        } else {
            Box(
                Modifier
                    .size(width = 30.dp, height = 28.dp)
                    .clickableNoIndication(onClick = onClick, onLongClick = hold),
                contentAlignment = Alignment.CenterStart
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_volume_up),
                    contentDescription = stringResource(R.string.speech_read_aloud),
                    tint = LpmTheme.colors.secondaryLabel,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
        menu?.let {
            ContextMenu(expanded = open, onDismissRequest = { open = false }, content = it)
        }
    }
}
