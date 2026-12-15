package cx.lpm.mobile.feature.speech.playback

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * [NowPlaying] as [SpeechPlaybackService]: started with the first reading, it shows
 * [info] in its media session and notification and stops itself once it's null. Android
 * may stop it while a long-paused app sleeps; it's started again with the next change.
 */
@Singleton
class ServiceNowPlaying @Inject constructor(
    @param:ApplicationContext private val context: Context
) : NowPlaying {
    private val mutableInfo = MutableStateFlow<NowPlayingInfo?>(null)

    /** What the media controls show; null while nothing is being read. */
    val info: StateFlow<NowPlayingInfo?> = mutableInfo.asStateFlow()

    override var listensAway = false
        internal set

    internal var serviceUp = false

    init {
        // Left by a process that ended while reading rested, with nothing behind it now.
        context.getSystemService(NotificationManager::class.java).cancel(NOW_PLAYING_ID)
    }

    override fun update(info: NowPlayingInfo) {
        val starting = mutableInfo.value == null || !serviceUp
        mutableInfo.value = info
        if (!starting) return
        // Reading starts from a tap in the app, so the service may start in the
        // foreground; if the system refuses, reading goes on without the controls.
        runCatching {
            context.startForegroundService(Intent(context, SpeechPlaybackService::class.java))
        }
    }

    override fun clear() {
        mutableInfo.value = null
    }
}
