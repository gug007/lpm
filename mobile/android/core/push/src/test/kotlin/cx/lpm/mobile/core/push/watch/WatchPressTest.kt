package cx.lpm.mobile.core.push.watch

import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushAsk
import cx.lpm.mobile.core.data.push.PushKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** A watch button's id, and the press it makes as the notification's own button. */
class WatchPressTest {
    private val alert = PushAlert(
        serverId = "srv-1",
        project = "api",
        title = "API",
        body = "Claude — Agent is waiting for you",
        kind = PushKind.Waiting,
        target = "terminal",
        terminalId = "t-1",
        automationId = null,
        statusKey = "claude_code_t-1",
        status = "Waiting",
        ts = 42
    )

    @Test
    fun everyPressSurvivesItsTripThroughTheWatch() {
        val presses = listOf(
            WatchPress.Answer(AgentAnswerAction.Allow),
            WatchPress.Answer(AgentAnswerAction.Deny),
            WatchPress.Answer(AgentAnswerAction.Reply),
            WatchPress.Answer(AgentAnswerAction.Pick, "2"),
            WatchPress.Answer(AgentAnswerAction.Input, "3"),
            WatchPress.Answer(AgentAnswerAction.Always),
            WatchPress.Ask(PushAsk.Press.Yes),
            WatchPress.Ask(PushAsk.Press.No),
            WatchPress.Ask(PushAsk.Press.Pick(1)),
            WatchPress.Ask(PushAsk.Press.Words)
        )
        assertEquals(
            listOf("allow", "deny", "reply", "pick:2", "input:3", "always") +
                listOf("ask:yes", "ask:no", "ask:pick:1", "ask:words"),
            presses.map { it.id }
        )
        assertEquals(presses, presses.map { WatchPress.of(it.id) })
    }

    @Test
    fun anUnknownIdIsNoPress() {
        assertNull(WatchPress.of("launch"))
        assertNull(WatchPress.of("ask:maybe"))
    }

    @Test
    fun anAnswerIsTheRequestTheNotificationsButtonMakes() {
        val pick = WatchPress.Answer(AgentAnswerAction.Pick, "2").request(alert, "c1", null)
        assertEquals(alert, pick.alert)
        assertEquals("c1", pick.tag)
        assertEquals(AgentAnswerAction.Pick, pick.action)
        assertEquals("2", pick.option)
        assertNull(pick.text)

        val words = WatchPress.Ask(PushAsk.Press.Words).request(alert, "c1", "Ship it")
        assertNull(words.action)
        assertEquals(PushAsk.Press.Words, words.press)
        assertEquals("Ship it", words.text)
    }
}
