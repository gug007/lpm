package cx.lpm.mobile.core.push

import android.content.Context
import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.notificationPrefs
import cx.lpm.mobile.core.data.push.PushMacNotice
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.tellwhen.TellWhenStore
import cx.lpm.mobile.core.model.TellWhenNews
import dagger.hilt.android.qualifiers.ApplicationContext
import java.time.LocalTime
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * Posts [TellWhenStore]'s news over the open app, where the Mac sends no push: the same
 * notification, opening the same tab. In Demo Mode, or where this app may post none, an
 * alert says it.
 */
@Singleton
class TellWhenNotifier @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val session: MacSession,
    private val prefs: AppPreferences,
    @param:ApplicationScope private val scope: CoroutineScope
) {
    fun start() {
        scope.launch { session.store<TellWhenStore>().news.collect(::show) }
    }

    private fun show(news: TellWhenNews) {
        val state = session.state.value
        if (state.demoMode || !context.mayPostNotifications()) {
            return session.store<TellWhenStore>().showInApp(news)
        }
        val notice = PushMacNotice(
            serverId = state.activeRecord?.serverId?.takeIf { it.isNotEmpty() },
            target = PushMacNotice.TELL_WHEN,
            title = news.title,
            body = news.body,
            key = "tellWhen:${news.id}",
            project = news.project,
            terminalId = news.terminalId
        )
        val quiet = prefs.notificationPrefs.quiet.quiets("", LocalTime.now())
        context.notifyIfAllowed(notice.key, AlertExtras.NOTIFICATION_ID) {
            context.macNoticeNotification(notice, notice.key, quiet).build()
        }
    }
}
