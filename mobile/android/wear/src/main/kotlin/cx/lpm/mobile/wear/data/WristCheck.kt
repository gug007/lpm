package cx.lpm.mobile.wear.data

import android.app.KeyguardManager
import android.content.Context
import android.os.Build
import cx.lpm.mobile.wear.R
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

/**
 * A press that acts on the Mac needs the watch locked to its owner, as a notification's
 * button needs the phone unlocked (iOS `WristCheck`). A Wear OS watch with a screen lock
 * locks itself once it leaves the wrist. The demo Mac's items and plans don't ask.
 */
@Singleton
class WristCheck @Inject constructor(@param:ApplicationContext private val context: Context) {
    /** Null when the watch may act; else what the user has to do first. */
    fun confirm(): String? {
        // An emulator has no wrist, as the iOS check skips the Simulator.
        if (Build.HARDWARE in EMULATORS) return null
        val keyguard = context.getSystemService(KeyguardManager::class.java)
        return when {
            !keyguard.isDeviceSecure -> context.getString(R.string.wear_set_screen_lock)
            keyguard.isDeviceLocked -> context.getString(R.string.wear_unlock_watch)
            else -> null
        }
    }

    private companion object {
        val EMULATORS = setOf("ranchu", "goldfish")
    }
}
