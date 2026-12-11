package cx.lpm.mobile.feature.speech.catchup

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import cx.lpm.mobile.core.data.lock.AppLock
import cx.lpm.mobile.feature.speech.playback.NowPlaying
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject

/** Where the listener is: at the screen or away from it, with headphones on or not. */
interface CatchUpSurroundings {
    val away: Boolean

    /** Headphones, whose button plays and pauses. */
    val headphones: Boolean

    /**
     * Whether the microphone may open with the app out of sight: the service holds it,
     * there are headphones on so it's their wearer who pressed play, and lpm's own lock
     * isn't in the way.
     */
    val mayListenAway: Boolean
}

class AndroidCatchUpSurroundings @Inject constructor(
    @ApplicationContext context: Context,
    private val lock: AppLock,
    private val nowPlaying: NowPlaying
) : CatchUpSurroundings {
    private val audio = context.getSystemService(AudioManager::class.java)

    override val away: Boolean
        get() = !ProcessLifecycleOwner.get().lifecycle.currentState.isAtLeast(
            Lifecycle.State.STARTED
        )

    override val headphones: Boolean
        get() = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { it.type in WORN }

    override val mayListenAway: Boolean
        get() = headphones && !lock.state.value.enabled && nowPlaying.listensAway

    private companion object {
        val WORN = buildSet {
            add(AudioDeviceInfo.TYPE_WIRED_HEADPHONES)
            add(AudioDeviceInfo.TYPE_WIRED_HEADSET)
            add(AudioDeviceInfo.TYPE_USB_HEADSET)
            add(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP)
            add(AudioDeviceInfo.TYPE_BLUETOOTH_SCO)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                add(AudioDeviceInfo.TYPE_BLE_HEADSET)
            }
        }
    }
}
