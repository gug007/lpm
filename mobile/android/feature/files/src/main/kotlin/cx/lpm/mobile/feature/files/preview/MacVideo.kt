package cx.lpm.mobile.feature.files.preview

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.ui.media.VideoPlayback
import cx.lpm.mobile.feature.files.R
import cx.lpm.mobile.feature.files.fetch.FileFetch

/**
 * A video on the Mac, playing as soon as it's copied over, with its [still] until then.
 * [playback] says where it is.
 */
@Composable
fun MacVideo(
    session: SessionKey,
    project: String,
    path: String,
    playback: VideoPlayback,
    modifier: Modifier = Modifier,
    viewModel: MacVideoViewModel =
        hiltViewModel<MacVideoViewModel, MacVideoViewModel.Factory>(
            key = "mac-video:$session:$path",
            creationCallback = { it.create(MacVideoViewModel.Video(session, project, path)) }
        ),
    still: @Composable () -> Unit = {}
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val activity = LocalActivity.current
    DisposableEffect(viewModel) {
        viewModel.open()
        onDispose { if (activity?.isChangingConfigurations != true) viewModel.close() }
    }
    Box(modifier.background(Color.Black), contentAlignment = Alignment.Center) {
        when (val phase = state.phase) {
            is FileFetch.Phase.Ready -> MediaPlayer(
                phase.file,
                Modifier.fillMaxSize(),
                place = path,
                playback = playback
            )

            FileFetch.Phase.Loading -> {
                still()
                Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.35f)))
                ActivityIndicator(color = Color.White)
            }

            is FileFetch.Phase.Failed -> Column(
                Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = phase.message,
                    style = LpmTheme.typography.subheadline,
                    color = Color.White,
                    textAlign = TextAlign.Center
                )
                CapsuleButton(
                    text = stringResource(R.string.files_try_again),
                    onClick = viewModel::retry,
                    color = Color.White
                )
            }
        }
    }
}
