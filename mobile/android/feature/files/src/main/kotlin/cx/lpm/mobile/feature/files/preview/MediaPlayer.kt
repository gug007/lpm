package cx.lpm.mobile.feature.files.preview

import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import cx.lpm.mobile.core.ui.media.VideoPlayback
import java.io.File
import kotlinx.coroutines.delay

/**
 * Video and audio in the platform player (iOS `MediaPlayerView`, AVKit): playing
 * at once, with scrubbing and its controls; it pauses when the app leaves the
 * screen and lets go of the audio when the sheet closes. A [playback] has it start where
 * that is, and follows it.
 */
@Composable
internal fun MediaPlayer(
    file: File,
    modifier: Modifier = Modifier,
    playback: VideoPlayback? = null
) {
    val context = LocalContext.current
    val player = remember(file) {
        ExoPlayer.Builder(context)
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(C.USAGE_MEDIA)
                    .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
                    .build(),
                true
            )
            .build()
            .apply {
                setMediaItem(MediaItem.fromUri(Uri.fromFile(file)))
                playback?.let { seekTo((it.second * 1000).toLong()) }
                prepare()
                playWhenReady = true
            }
    }
    DisposableEffect(player) { onDispose(player::release) }
    LifecycleStartEffect(player) { onStopOrDispose { player.pause() } }
    playback?.let { Following(player, it) }
    AndroidView(
        factory = { PlayerView(it).apply { this.player = player } },
        modifier = modifier,
        onRelease = { it.player = null }
    )
}

/** Tells [playback] where the player is: four times a second while it plays, and at each jump. */
@Composable
private fun Following(player: ExoPlayer, playback: VideoPlayback) {
    var playing by remember(player) { mutableStateOf(player.isPlaying) }
    DisposableEffect(player, playback) {
        val listener = object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                playing = isPlaying
            }

            override fun onPositionDiscontinuity(
                oldPosition: Player.PositionInfo,
                newPosition: Player.PositionInfo,
                reason: Int
            ) {
                playback.second = newPosition.positionMs / 1000.0
            }
        }
        player.addListener(listener)
        playback.seek = { second ->
            player.seekTo((second * 1000).toLong())
            player.play()
        }
        onDispose {
            player.removeListener(listener)
            playback.seek = {}
        }
    }
    LaunchedEffect(player, playback, playing) {
        while (playing) {
            playback.second = player.currentPosition / 1000.0
            delay(FOLLOW_MS)
        }
    }
}

private const val FOLLOW_MS = 250L
