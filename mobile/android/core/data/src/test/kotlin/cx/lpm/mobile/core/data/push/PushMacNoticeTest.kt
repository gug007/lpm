package cx.lpm.mobile.core.data.push

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PushMacNoticeTest {
    private fun obj(json: String) = Json.parseToJsonElement(json) as JsonObject

    private val keepAwake =
        """{"serverId":"srv-1","target":"keepAwake","title":"Studio can sleep in 5 min",""" +
            """"body":"The time you set is running out.","ts":7,"key":"keepAwake"}"""

    @Test
    fun `Keep awake about to let go is shown in the Mac's words`() {
        assertEquals(
            PushMacNotice(
                serverId = "srv-1",
                target = PushMacNotice.KEEP_AWAKE,
                title = "Studio can sleep in 5 min",
                body = "The time you set is running out.",
                key = "keepAwake"
            ),
            PushMacNotice.parse(obj(keepAwake))
        )
        assertNull(PushAlert.parse(obj(keepAwake)))
        assertNull(PushRecap.parse(obj(keepAwake)))
    }

    @Test
    fun `a mail account that stopped listening is shown as given`() {
        val mail =
            """{"serverId":"srv-1","target":"keepAwake",""" +
                """"title":"Support on Studio stopped listening for mail",""" +
                """"body":"Gmail no longer accepts its app password.","ts":7,"key":"mail:a1"}"""
        assertEquals(
            PushMacNotice(
                serverId = "srv-1",
                target = PushMacNotice.KEEP_AWAKE,
                title = "Support on Studio stopped listening for mail",
                body = "Gmail no longer accepts its app password.",
                key = "mail:a1"
            ),
            PushMacNotice.parse(obj(mail))
        )
    }

    @Test
    fun `only the news that the disk is low opens its card, also from an older Mac`() {
        fun disk(title: String, more: String = "") = PushMacNotice.parse(
            obj("""{"target":"keepAwake","title":"$title","body":"b","key":"disk"$more}""")
        )?.disk
        assertEquals(DiskNotice("Studio is full", "b"), disk("Studio is full", ""","low":true"""))
        assertEquals(
            DiskNotice("Studio is low on disk space", "b"),
            disk("Studio is low on disk space")
        )
        assertNull(disk("Freed 12 GB on Studio"))
        assertNull(PushMacNotice.parse(obj(keepAwake))?.disk)
    }

    @Test
    fun `only Mac notices with a title are read`() {
        assertEquals(
            PushMacNotice.USAGE,
            PushMacNotice.parse(obj("""{"target":"usage","title":"Codex reset"}"""))?.target
        )
        assertNull(PushMacNotice.parse(obj("""{"target":"keepAwake"}""")))
        assertNull(PushMacNotice.parse(obj("""{"target":"recap","title":"Ready"}""")))
    }

    @Test
    fun `a tap opens Keep awake on the Mac it came from, with no project`() {
        val extras = mapOf("serverId" to "srv-1", "target" to "keepAwake")
        assertEquals(
            NotificationOpenTarget(
                serverId = "srv-1",
                project = "",
                kind = NotificationOpenTarget.Kind.KeepAwake,
                itemId = null
            ),
            NotificationOpenTarget.from(extras::get)
        )
    }

    @Test
    fun `an agent's sign-in request opens the app on its Mac, with no project`() {
        val signin =
            """{"serverId":"srv-1","target":"signin","project":"storefront",""" +
                """"title":"Sign-in needed · console.acme.dev",""" +
                """"body":"Codex in storefront: “Publish the 2.4 release notes”",""" +
                """"ts":5,"key":"signin:s1"}"""
        assertEquals(
            PushMacNotice(
                serverId = "srv-1",
                target = PushMacNotice.SIGNIN,
                title = "Sign-in needed · console.acme.dev",
                body = "Codex in storefront: “Publish the 2.4 release notes”",
                key = "signin:s1",
                project = "storefront"
            ),
            PushMacNotice.parse(obj(signin))
        )
        val extras = mapOf("serverId" to "srv-1", "target" to "signin", "project" to "storefront")
        assertEquals(
            NotificationOpenTarget(
                serverId = "srv-1",
                project = "",
                kind = NotificationOpenTarget.Kind.SignIn,
                itemId = null
            ),
            NotificationOpenTarget.from(extras::get)
        )
    }

    @Test
    fun `the Talk tile opens Talk on the Mac open now, with no project`() {
        val extras = mapOf("target" to "talk")
        assertEquals(
            NotificationOpenTarget(
                serverId = null,
                project = "",
                kind = NotificationOpenTarget.Kind.Talk,
                itemId = null
            ),
            NotificationOpenTarget.from(extras::get)
        )
    }

    private val ci =
        """{"serverId":"srv-1","target":"ci","project":"lpm","projectLabel":"lpm",""" +
            """"title":"lpm · main",""" +
            """"body":"CI failed: Linux host\nfcb454f feat(cli): add remote command execution",""" +
            """"ts":7,"key":"ci:lpm/main"}"""

    @Test
    fun `a CI result is shown in the Mac's words, and only with its project`() {
        assertEquals(
            PushMacNotice(
                serverId = "srv-1",
                target = PushMacNotice.CI,
                title = "lpm · main",
                body = "CI failed: Linux host\nfcb454f feat(cli): add remote command execution",
                key = "ci:lpm/main",
                project = "lpm"
            ),
            PushMacNotice.parse(obj(ci))
        )
        assertNull(PushMacNotice.parse(obj("""{"target":"ci","title":"lpm · main"}""")))
    }

    @Test
    fun `a tap on a CI result opens its project`() {
        val extras = mapOf("serverId" to "srv-1", "target" to "ci", "project" to "lpm")
        assertEquals(
            NotificationOpenTarget(
                serverId = "srv-1",
                project = "lpm",
                kind = NotificationOpenTarget.Kind.Project,
                itemId = null
            ),
            NotificationOpenTarget.from(extras::get)
        )
    }

    @Test
    fun `a tab sent from the Mac opens that tab, and only with its project and tab`() {
        val sent =
            """{"serverId":"srv-1","target":"openTab","project":"lpm","terminalId":"lpm-3",""" +
                """"title":"lpm","body":"Tap to open “Claude”, sent from Studio Mac.",""" +
                """"key":"openTab:lpm-3"}"""
        assertEquals(
            PushMacNotice(
                serverId = "srv-1",
                target = PushMacNotice.OPEN_TAB,
                title = "lpm",
                body = "Tap to open “Claude”, sent from Studio Mac.",
                key = "openTab:lpm-3",
                project = "lpm",
                terminalId = "lpm-3"
            ),
            PushMacNotice.parse(obj(sent))
        )
        assertNull(
            PushMacNotice.parse(obj("""{"target":"openTab","title":"lpm","project":"lpm"}"""))
        )
        assertNull(
            PushMacNotice.parse(obj("""{"target":"openTab","title":"lpm","terminalId":"t"}"""))
        )
    }

    @Test
    fun `a command or action that finished opens its tab, or its project without one`() {
        fun sent(tab: String) =
            """{"serverId":"srv-1","target":"tellWhen","project":"lpm","projectLabel":"lpm",""" +
                """"title":"lpm","body":"npm test succeeded after 5s.","ts":1,$tab""" +
                """"key":"tellWhen:lpm-3"}"""
        val notice = PushMacNotice(
            serverId = "srv-1",
            target = PushMacNotice.TELL_WHEN,
            title = "lpm",
            body = "npm test succeeded after 5s.",
            key = "tellWhen:lpm-3",
            project = "lpm",
            terminalId = "lpm-3"
        )
        assertEquals(notice, PushMacNotice.parse(obj(sent(""""terminalId":"lpm-3","""))))
        assertEquals(notice.copy(terminalId = null), PushMacNotice.parse(obj(sent(""))))
        assertNull(PushMacNotice.parse(obj("""{"target":"tellWhen","title":"lpm"}""")))
    }
}
