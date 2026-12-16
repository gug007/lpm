package cx.lpm.mobile.core.push

import android.Manifest
import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.tellwhen.TellWhenStore
import cx.lpm.mobile.core.testing.TestSession
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
class TellWhenNotifierTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val manager = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    /** The open app hears that [target] is over. */
    private suspend fun TestScope.told(target: String, tab: Boolean): TestSession {
        val t = TestSession(this, setOf(SessionStore.Factory(::TellWhenStore)))
        t.prefs.load()
        val socket = t.connectReady(features = listOf(LpmClient.TELL_WHEN_FEATURE))
        manager.createNotificationChannel(
            NotificationChannel(TELL_WHEN_CHANNEL, "Tell", NotificationManager.IMPORTANCE_DEFAULT)
        )
        TellWhenNotifier(app, t.session, t.prefs, backgroundScope).start()
        t.scheduler.runCurrent()
        socket.receive(
            """{"t":"tellWhenDone","project":"web",$target,"title":"Web",""" +
                """"body":"npm test failed after 5s: exit code 1.","ts":1,"tab":$tab}"""
        )
        t.scheduler.runCurrent()
        return t
    }

    private fun open() = manager.activeNotifications.single().notification.let {
        assertEquals("Web", it.extras.getString(Notification.EXTRA_TITLE))
        assertEquals(
            "npm test failed after 5s: exit code 1.",
            it.extras.getCharSequence(Notification.EXTRA_TEXT).toString()
        )
        assertEquals(TELL_WHEN_CHANNEL, it.channelId)
        shadowOf(it.contentIntent).savedIntent
    }

    @Test
    fun theNewsOpensTheTabOrItsProjectWithoutOne() = runTest {
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        val t = told(""""terminal":"web-1"""", tab = true)
        assertEquals("terminal", open().getStringExtra("target"))
        assertEquals("web-1", open().getStringExtra("terminalId"))
        assertEquals("web", open().getStringExtra("project"))
        assertNull(t.session.alerts.alerts.value.notice)

        manager.cancelAll()
        told(""""runId":"r"""", tab = false)
        assertEquals("project", open().getStringExtra("target"))
        assertNull(open().getStringExtra("terminalId"))
    }

    @Test
    fun anAlertSaysItWhereNotificationsArentAllowed() = runTest {
        shadowOf(app).denyPermissions(Manifest.permission.POST_NOTIFICATIONS)
        val t = told(""""terminal":"web-1"""", tab = true)
        assertTrue(manager.activeNotifications.isEmpty())
        assertEquals(
            "npm test failed after 5s: exit code 1.",
            t.session.alerts.alerts.value.notice
        )
    }
}
