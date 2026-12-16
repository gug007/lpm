package cx.lpm.mobile.feature.speech.playback

/**
 * The system's media controls for the reading (iOS Now Playing): the title and project on
 * the lock screen and in the notification shade, playing or paused. No duration is
 * knowable up front, so none is shown, as iOS shows a live stream.
 */
interface NowPlaying {
    /** Whether the microphone may open with the app out of sight. */
    val listensAway: Boolean

    fun update(info: NowPlayingInfo)

    fun clear()
}

data class NowPlayingInfo(
    val title: String,
    val subtitle: String,
    val playing: Boolean,
    /** The Mac's clip, whose skips move by 15 seconds instead of a sentence. */
    val seekable: Boolean = false,
    /** Catch up, whose skips move between replies and which can listen to one. */
    val replies: Boolean = false,
    /** Paused by a call or another app's sound, and reading again once it ends. */
    val resumes: Boolean = false
)
