package cx.lpm.mobile.feature.speech.playback

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.ui.dictation.hasMicrophone
import cx.lpm.mobile.feature.speech.R
import cx.lpm.mobile.feature.speech.data.SpeechRemote
import cx.lpm.mobile.feature.speech.data.SpeechStore
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject
import kotlin.time.Duration.Companion.minutes
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Keeps reading going with the screen off and puts it on the lock screen and in the
 * notification shade (iOS's `.playback` audio session, Now Playing and remote
 * commands): a media-playback foreground service with a media session whose play,
 * pause, skip and stop drive the [SpeechStore]. Paused a while, it leaves the foreground
 * so Android may put the app to sleep, as iOS suspends a paused app.
 */
internal const val NOW_PLAYING_ID = 0x5EEC

@AndroidEntryPoint
class SpeechPlaybackService : Service() {
    @Inject lateinit var nowPlaying: ServiceNowPlaying

    @Inject lateinit var speech: SpeechStore

    private val scope = MainScope()
    private lateinit var session: MediaSession
    private var lastStartId = 0
    private var foreground = false
    private val resting = PausedRest(scope, REST_AFTER) {
        foreground = false
        stopForeground(STOP_FOREGROUND_DETACH)
    }

    override fun onCreate() {
        super.onCreate()
        nowPlaying.serviceUp = true
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(
                CHANNEL,
                getString(R.string.speech_title),
                NotificationManager.IMPORTANCE_LOW
            )
        )
        session = MediaSession(this, TAG).apply {
            setCallback(commands)
            isActive = true
        }
        scope.launch { nowPlaying.info.collect(::render) }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        lastStartId = startId
        when (intent?.action) {
            ACTION_TOGGLE -> speech.remote(SpeechRemote.Toggle)
            ACTION_PREVIOUS -> speech.remote(SpeechRemote.Previous)
            ACTION_NEXT -> speech.remote(SpeechRemote.Next)
            ACTION_STOP -> speech.remote(SpeechRemote.Stop)
        }
        val info = nowPlaying.info.value
        wake(info ?: NowPlayingInfo("", "", playing = false))
        if (info == null) finish() else rest(info)
        return START_NOT_STICKY
    }

    /** Swiping the app away ends the reading, as quitting it does on iOS. */
    override fun onTaskRemoved(rootIntent: Intent?) {
        speech.remote(SpeechRemote.Stop)
    }

    /** Stopped while resting too: its controls go with the session. */
    override fun onDestroy() {
        nowPlaying.listensAway = false
        nowPlaying.serviceUp = false
        scope.cancel()
        session.release()
        getSystemService(NotificationManager::class.java).cancel(NOW_PLAYING_ID)
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun render(info: NowPlayingInfo?) {
        if (info == null) {
            finish()
            return
        }
        session.setMetadata(
            MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, info.title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, info.subtitle)
                .build()
        )
        session.setPlaybackState(
            PlaybackState.Builder()
                .setActions(ACTIONS)
                .setState(
                    if (info.playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED,
                    PlaybackState.PLAYBACK_POSITION_UNKNOWN,
                    if (info.playing) 1f else 0f
                )
                .build()
        )
        when {
            // Played again after resting: from the app, the notification, the lock screen
            // or headphones, each of which lets it back into the foreground.
            !foreground && info.playing -> wake(info)

            // The microphone was allowed since: the service takes it up while it may.
            foreground && info.replies && hasMicrophone() && !nowPlaying.listensAway ->
                startForegroundCompat(info)

            else -> show(info)
        }
        rest(info)
    }

    private fun show(info: NowPlayingInfo) {
        getSystemService(
            NotificationManager::class.java
        ).notify(NOW_PLAYING_ID, notification(info))
    }

    /** Its notification and media session stay while resting, for as long as Android keeps it. */
    private fun rest(info: NowPlayingInfo) =
        resting.follow(info, foreground, nowPlaying.listensAway)

    private fun wake(info: NowPlayingInfo) {
        if (runCatching { startForegroundCompat(info) }.isFailure) {
            foreground = false
            show(info)
        }
    }

    private fun finish() {
        resting.cancel()
        foreground = false
        nowPlaying.listensAway = false
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf(lastStartId)
    }

    /**
     * Catch up also holds the microphone type, for a reply asked for from the lock screen
     * or headphones. The system grants it only while the app is on screen, and refuses
     * the service outright otherwise.
     */
    private fun startForegroundCompat(info: NowPlayingInfo) {
        val notification = notification(info)
        foreground = true
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            startForeground(NOW_PLAYING_ID, notification)
            nowPlaying.listensAway = hasMicrophone()
            return
        }
        val playback = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
        val listens = info.replies && hasMicrophone()
        if (listens && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val both = playback or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            nowPlaying.listensAway =
                runCatching { startForeground(NOW_PLAYING_ID, notification, both) }.isSuccess
            if (nowPlaying.listensAway) return
        } else {
            nowPlaying.listensAway = listens
        }
        startForeground(NOW_PLAYING_ID, notification, playback)
    }

    private fun notification(info: NowPlayingInfo): Notification {
        val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
            PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE)
        }
        return Notification.Builder(this, CHANNEL)
            .setSmallIcon(DesignR.drawable.ic_volume_up)
            .setContentTitle(info.title)
            .setContentText(info.subtitle)
            .setContentIntent(open)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .addAction(
                action(
                    DesignR.drawable.ic_skip_previous_fill,
                    info.previousLabel,
                    ACTION_PREVIOUS
                )
            )
            .addAction(
                if (info.playing) {
                    action(DesignR.drawable.ic_pause_fill, R.string.speech_pause, ACTION_TOGGLE)
                } else {
                    action(DesignR.drawable.ic_play_arrow_fill, R.string.speech_play, ACTION_TOGGLE)
                }
            )
            .addAction(
                action(
                    DesignR.drawable.ic_skip_next_fill,
                    info.nextLabel,
                    ACTION_NEXT
                )
            )
            .addAction(action(DesignR.drawable.ic_close, R.string.speech_stop_reading, ACTION_STOP))
            .setStyle(
                Notification.MediaStyle()
                    .setMediaSession(session.sessionToken)
                    .setShowActionsInCompactView(0, 1, 2)
            )
            .build()
    }

    private fun action(
        @DrawableRes icon: Int,
        @StringRes label: Int,
        action: String
    ): Notification.Action {
        val intent = Intent(this, SpeechPlaybackService::class.java).setAction(action)
        val pending =
            PendingIntent.getService(this, action.hashCode(), intent, PendingIntent.FLAG_IMMUTABLE)
        val image = Icon.createWithResource(this, icon)
        return Notification.Action.Builder(image, getString(label), pending).build()
    }

    /** The lock screen's and headphones' controls (iOS `MPRemoteCommandCenter`). */
    private val commands = object : MediaSession.Callback() {
        override fun onPlay() = speech.remote(SpeechRemote.Play)

        override fun onPause() = speech.remote(SpeechRemote.Pause)

        override fun onStop() = speech.remote(SpeechRemote.Stop)

        override fun onSkipToNext() = speech.remote(SpeechRemote.Next)

        override fun onSkipToPrevious() = speech.remote(SpeechRemote.Previous)
    }

    private val NowPlayingInfo.previousLabel: Int
        get() = when {
            replies -> R.string.catch_up_replay
            seekable -> R.string.speech_back_15
            else -> R.string.speech_previous_sentence
        }

    private val NowPlayingInfo.nextLabel: Int
        get() = when {
            replies -> R.string.catch_up_skip
            seekable -> R.string.speech_forward_15
            else -> R.string.speech_next_sentence
        }

    private companion object {
        const val TAG = "lpm-speech"
        const val CHANNEL = "read-aloud"
        val REST_AFTER = 10.minutes
        const val ACTION_TOGGLE = "cx.lpm.mobile.speech.TOGGLE"
        const val ACTION_PREVIOUS = "cx.lpm.mobile.speech.PREVIOUS"
        const val ACTION_NEXT = "cx.lpm.mobile.speech.NEXT"
        const val ACTION_STOP = "cx.lpm.mobile.speech.STOP"
        const val ACTIONS = PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or
            PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_STOP or
            PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS
    }
}
