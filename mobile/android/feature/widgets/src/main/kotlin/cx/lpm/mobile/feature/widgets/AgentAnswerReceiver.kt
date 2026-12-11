package cx.lpm.mobile.feature.widgets

import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.widget.AgentWidgetSurface
import cx.lpm.mobile.core.data.widget.WidgetAnswers
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * Where an option pressed on the Agents widget lands (iOS `WidgetAnswerIntent`): it goes to
 * the Mac while the broadcast is held open, as a notification's buttons do, and the widget
 * then says how it went. Nothing is sent from a locked phone, nor past the app's own lock,
 * whose widget opens the app instead.
 */
@AndroidEntryPoint
class AgentAnswerReceiver : BroadcastReceiver() {
    @Inject
    lateinit var answers: WidgetAnswers

    @Inject
    lateinit var prefs: AppPreferences

    @Inject
    lateinit var surface: AgentWidgetSurface

    @Inject
    @ApplicationScope
    lateinit var scope: CoroutineScope

    override fun onReceive(context: Context, intent: Intent) {
        val answer = WidgetAnswerExtra.from(intent) ?: return
        if (context.getSystemService(KeyguardManager::class.java)?.isDeviceLocked == true) return
        val pending = goAsync()
        scope.launch {
            try {
                prefs.load()
                // Drawn before the lock was turned on: the redrawn widget opens the app.
                if (prefs.bool(PreferenceKeys.LOCK_ENABLED) == true) {
                    surface.refresh()
                } else {
                    answers.send(answer)
                }
            } finally {
                pending.finish()
            }
        }
    }
}
