package cx.lpm.mobile.feature.files.preview

import android.net.Uri
import android.webkit.MimeTypeMap
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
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
import cx.lpm.mobile.core.ui.media.LocalVideoPlaces
import cx.lpm.mobile.core.ui.media.VideoPlayback
import java.io.File
import kotlinx.coroutines.delay

/**
 * Video and audio in the platform player (iOS `MediaPlayerView`, AVKit): playing
 * at once, with scrubbing and its controls; it pauses when the app leaves the
 * screen and lets go of the audio when the sheet closes. A [playback] has it start where
 * that is, and follows it. A video with a [place], its path on the Mac, goes on from where it
 * was left.
 */
@Composable
internal fun MediaPlayer(
    file: File,
    modifier: Modifier = Modifier,
    place: String? = null,
    playback: VideoPlayback? = null
) {
    val places = LocalVideoPlaces.current
    val follows = playback ?: place?.let {
        rememberSaveable(it, saver = VideoPlayback.Saver) {
            VideoPlayback(places?.place(it) ?: 0.0)
        }
    }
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
                follows?.let { seekTo((it.second * 1000).toLong()) }
                prepare()
                playWhenReady = true
            }
    }
    val keep = { settled: Boolean ->
        // Its length isn't known until it has loaded, nor then where it is.
        if (place != null && player.duration != C.TIME_UNSET) {
            val at = player.currentPosition / 1000.0
            places?.keep(place, at, player.duration / 1000.0, settled)
        }
    }
    DisposableEffect(player) {
        onDispose {
            keep(true)
            player.release()
        }
    }
    LifecycleStartEffect(player) { onStopOrDispose { player.pause() } }
    follows?.let { Following(player, it) { keep(false) } }
    AndroidView(
        factory = { PlayerView(it).apply { this.player = player } },
        modifier = modifier,
        onRelease = { it.player = null }
    )
}

/** Tells [playback] where the player is: four times a second while it plays, and at each jump. */
@Composable
private fun Following(player: ExoPlayer, playback: VideoPlayback, onMove: () -> Unit) {
    val moved by rememberUpdatedState(onMove)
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
            moved()
            delay(FOLLOW_MS)
        }
    }
}

internal fun isVideo(path: String): Boolean = MimeTypeMap.getSingleton()
    .getMimeTypeFromExtension(path.substringAfterLast('.').lowercase())
    ?.startsWith("video/") == true

private const val FOLLOW_MS = 250L
