package cx.lpm.mobile.feature.speech.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ReadingMode
import cx.lpm.mobile.core.designsystem.component.ReadingPill
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.speech.R

/**
 * "Read aloud" beside a message's copy button; while that message is being read it
 * becomes the "Reading" pill, which stops it. [sourceId] tells the reader which
 * message is playing.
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
    ReadAloudToggle(mode = reading.mode, onClick = reading.toggle, modifier = modifier)
}

/** The speaker, or how the reading goes ([mode]) while the message is read. */
@Composable
fun ReadAloudToggle(mode: ReadingMode?, onClick: () -> Unit, modifier: Modifier = Modifier) {
    if (mode != null) {
        ReadingPill(mode = mode, onClick = onClick, modifier = modifier)
        return
    }
    Box(
        modifier
            .size(width = 30.dp, height = 28.dp)
            .clickableNoIndication(onClick = onClick),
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
