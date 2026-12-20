package cx.lpm.mobile.core.push.watch

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.LiveSnapshot
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushDialog
import cx.lpm.mobile.core.data.push.PushKind
import cx.lpm.mobile.core.data.widget.widgetAsk
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentWidgetAnswer
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.model.AgentWidgetRow
import cx.lpm.mobile.core.model.AgentWidgetWait
import cx.lpm.mobile.core.model.settled
import cx.lpm.mobile.core.watch.WatchAge
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.core.watch.WatchKind
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/**
 * What the watch is told of agents the phone isn't watching live: who still waits, who
 * works, as of when, and who has moved on. iOS's WatchAgentsTests.
 */
@RunWith(RobolectricTestRunner::class)
class WatchAgentsTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val now = 1_800_000_000_000
    private val minute = 60_000L

    private val dialog = PushDialog(
        id = "d1",
        question = "Do you want to proceed?",
        details = listOf("Bash command", "rm -rf build"),
        allow = "Yes",
        allowKey = "1",
        inputKey = "2",
        input = "Tell Claude"
    )

    private fun row(
        key: String,
        state: AgentState,
        since: Long?,
        until: Long? = null,
        asks: Boolean = false
    ) = AgentWidgetRow(
        project = "api",
        key = key,
        terminalId = "t-$key",
        title = "Tab $key",
        state = state,
        since = since,
        until = until,
        ask = if (asks) dialog.widgetAsk(since!!) else null,
        projectLabel = "API"
    )

    private fun mac(vararg rows: AgentWidgetRow, listed: Long = 0) =
        AgentWidgetMac("srv", rows.toList(), listedAt = listed)

    private class Pushed(val key: String, val state: String, val since: Long)

    private fun pushed(waiting: Int, working: Int, ts: Long, vararg agents: Pushed): LiveSnapshot {
        val named = agents.joinToString(",") {
            """{"project":"api","projectLabel":"API","terminal":"Tab ${it.key}",""" +
                """"terminalId":"t-${it.key}","key":"${it.key}","state":"${it.state}",""" +
                """"since":${it.since},"turnStart":${it.since},"endedAt":0}"""
        }
        return LiveSnapshot.parse(
            Json.parseToJsonElement(
                """{"live":${waiting + working > 0},"waiting":$waiting,"working":$working,""" +
                    """"ts":$ts,"agents":[$named]}"""
            ).jsonObject
        )
    }

    private fun note(key: String, ts: Long) = PushAlert(
        serverId = "srv",
        project = "api",
        title = "API",
        body = "Tab $key — Agent is waiting for you",
        kind = PushKind.Waiting,
        target = "terminal",
        terminalId = "t-$key",
        automationId = null,
        statusKey = key,
        status = "Waiting",
        ts = ts,
        actions = listOf(AgentAnswerAction.Input, AgentAnswerAction.Allow, AgentAnswerAction.Deny),
        dialog = dialog,
        terminal = "Tab $key"
    )

    private fun items(agents: WatchAgents, vararg notes: PushAlert): List<WatchItem> =
        app.watchItems(
            notes.mapIndexed { i, alert ->
                WatchItems.Shown("n${i + 1}", alert, alert.ts!!, app.watchButtons(alert))
            },
            agents
        )

    @Test
    fun theLiveMacsAgentsAreTrueNow() {
        val live = mac(
            row("b", AgentState.Working, now - 3 * minute),
            row("a", AgentState.Working, now - 12 * minute),
            row("c", AgentState.NeedsYou, now - minute),
            row("d", AgentState.Done, null)
        )
        val saved = mac(row("old", AgentState.Working, 1), listed = now)
        val agents = WatchAgents(listOf(saved), live, now = now)

        val working = agents.working!!
        assertEquals(listOf("Tab a", "Tab b"), working.agents.map { it.agent })
        assertEquals(listOf("API", "API"), working.agents.map { it.project })
        assertEquals(listOf("12m", "3m"), working.agents.map { it.elapsed(now) })
        assertNull(WatchAge.old(working.asOf!!, now))
        assertEquals(listOf("c"), agents.waiting.map { it.row.key })
    }

    @Test
    fun anAgentLastSeenWorkingSaysWhenAndThenGoes() {
        val left = now - 40 * minute
        val row = row("a", AgentState.Working, left - 5 * minute)
        val working = WatchAgents(listOf(mac(row, listed = left)), now = now).working!!
        assertEquals("40m", WatchAge.old(working.asOf!!, now))
        assertEquals("5m", working.agents[0].elapsed(now))

        assertNull(working.at(now + 90 * minute))
        val long = mac(row("a", AgentState.Working, 1), listed = now - 3 * 60 * minute)
        assertNull(WatchAgents(listOf(long), now = now).working)
    }

    @Test
    fun anAlertAboutOneAgentDoesntVouchForAnother() {
        val mac = mac(
            row("a", AgentState.Working, now - 70 * minute),
            row("b", AgentState.Done, null, until = now - minute),
            listed = now - 60 * minute
        ).copy(seenAt = now - minute)
        assertEquals(now - 60 * minute, WatchAgents(listOf(mac), now = now).working!!.asOf)
    }

    @Test
    fun theMacsLastPushReplacesWhatTheAppLeft() {
        val left = now - 30 * minute
        val saved = mac(
            row("a", AgentState.Working, left),
            row("b", AgentState.NeedsYou, left - minute),
            row("c", AgentState.NeedsYou, now - minute, asks = true),
            listed = left
        )
        val push = pushed(
            0,
            1,
            now - 5 * minute,
            Pushed("b", "Running", now - 5 * minute)
        )
        val agents = WatchAgents(listOf(saved), pushed = mapOf("srv" to push), now = now)
        assertEquals(listOf("Tab b"), agents.working!!.agents.map { it.agent })
        assertEquals(now - 5 * minute, agents.working.asOf)
        // An alert since the push still stands.
        assertEquals(listOf("c"), agents.waiting.map { it.row.key })

        val older = pushed(1, 0, left - minute, Pushed("a", "Waiting", left - minute))
        assertEquals(
            listOf("c", "b"),
            WatchAgents(listOf(saved), pushed = mapOf("srv" to older), now = now)
                .waiting.map { it.row.key }
        )
    }

    @Test
    fun anAgentWithdrawnSinceTheMacsLastPushStaysGone() {
        val push = pushed(
            1,
            1,
            now - 5 * minute,
            Pushed("a", "Waiting", now - 9 * minute),
            Pushed("b", "Running", now - 9 * minute)
        )
        fun clearedAt(at: Long): WatchAgents {
            val gone = row("a", AgentState.NeedsYou, null).identity
            val saved = mac(listed = now - 30 * minute).copy(cleared = mapOf(gone to at))
            return WatchAgents(listOf(saved), pushed = mapOf("srv" to push), now = now)
        }
        assertEquals(emptyList<Any>(), clearedAt(now - 2 * minute).waiting)
        assertEquals(
            listOf("Tab b"),
            clearedAt(now - 2 * minute).working!!.agents.map { it.agent }
        )
        assertEquals(1, clearedAt(now - 8 * minute).waiting.size)
    }

    @Test
    fun aPushThatCountsMoreThanItNamesSaysHowMany() {
        val saved = mac(
            row("w5", AgentState.NeedsYou, now - 50 * minute),
            listed = now - 45 * minute
        )
        val named = (1..4).map { Pushed("w$it", "Waiting", now - it * minute) }
        val push = pushed(5, 3, now - minute, *named.toTypedArray())
        val agents = WatchAgents(listOf(saved), pushed = mapOf("srv" to push), now = now)

        assertEquals(listOf("w1", "w2", "w3", "w4", "w5"), agents.waiting.map { it.row.key })
        assertEquals(3, agents.working!!.count)
        assertEquals(emptyList<Any>(), agents.working.agents)
        assertFalse(agents.movedOn("srv", "api", "w6", blocks = true, at = now - 2 * minute))
    }

    @Test
    fun aWaitWithNoWordForSixHoursIsntSaid() {
        val at = now - 7 * 60 * minute
        val saved = mac(row("a", AgentState.NeedsYou, at), listed = at)
        assertEquals(emptyList<Any>(), WatchAgents(listOf(saved), now = now).waiting)
    }

    @Test
    fun anAgentJustAnsweredIsAtWorkUntilItsMacSaysMore() {
        val live = mac(row("a", AgentState.NeedsYou, now - minute))
        fun answered(ago: Long) = WatchAgents(
            emptyList(),
            live,
            answered = mapOf(WatchAgents.AgentId("srv", "api", "a") to now - ago),
            now = now
        )
        assertEquals(0, answered(2_000).waiting.size)
        assertEquals(1, answered(2_000).working!!.count)
        assertEquals(1, answered(20_000).waiting.size)
        assertEquals(1, answered(2 * minute).waiting.size)
    }

    @Test
    fun clearingItsNotificationLeavesAWaitingAgentOnTheWatch() {
        val ts = now - 3 * minute
        val saved = mac(
            row("a", AgentState.NeedsYou, ts, asks = true),
            listed = now - 10 * minute
        )
        val agents = WatchAgents(listOf(saved), now = now)
        val noted = items(agents, note("a", ts)).single()
        assertEquals("n1", noted.id)

        val cleared = items(agents).single()
        assertTrue(isAgentItem(cleared.id))
        assertEquals(noted.copy(id = cleared.id, asOf = ts), cleared)
        assertEquals(WatchKind.Permission, cleared.kind)
    }

    @Test
    fun anAgentAnsweredElsewhereLeavesTheWatch() {
        val note = note("a", now - 10 * minute)
        val live = mac(row("a", AgentState.Working, now - 12 * minute))
        assertEquals(emptyList<Any>(), items(WatchAgents(emptyList(), live, now = now), note))

        fun pushedAt(ts: Long) = WatchAgents(
            emptyList(),
            pushed = mapOf("srv" to pushed(0, 1, ts, Pushed("a", "Running", ts))),
            now = now
        )
        assertEquals(emptyList<Any>(), items(pushedAt(now - minute), note))
        assertEquals(listOf("n1"), items(pushedAt(now - 12 * minute), note).map { it.id })
    }

    @Test
    fun aWaitThePhoneCantReadListsWithoutButtons() {
        val live = mac(row("a", AgentState.NeedsYou, now - minute))
        val item = items(WatchAgents(emptyList(), live, now = now)).single()
        assertEquals("Waiting for you", item.headline)
        assertEquals(WatchKind.Question, item.kind)
        assertEquals(emptyList<Any>(), item.buttons)
    }

    @Test
    fun aPressWithoutANotificationIsTheSameAnswer() {
        val ts = now - 3 * minute
        val saved = mac(row("a", AgentState.NeedsYou, ts, asks = true))
        val agent = WatchAgents(listOf(saved), now = now).waiting.single()
        val presses = listOf("allow" to null, "deny" to null, "input:2" to "Ask first")
        for ((id, text) in presses) {
            val press = WatchPress.of(id) as WatchPress.Answer
            assertEquals(press.request(note("a", ts), "n1", text).answer, press.to(agent, text))
        }
        assertNull((WatchPress.of("input:2") as WatchPress.Answer).to(agent, " "))
        assertNull((WatchPress.of("always") as WatchPress.Answer).to(agent, null))
    }

    @Test
    fun aPromptThatCanStopAskingSaysDontAskAgainWithOrWithoutItsNotification() {
        val ts = now - 3 * minute
        val always = dialog.copy(
            always = PushDialog.Always("3", "Allow all edits during this session")
        )
        val saved = mac(row("a", AgentState.NeedsYou, ts).copy(ask = always.widgetAsk(ts)))
        val agents = WatchAgents(listOf(saved), now = now)
        val note = note("a", ts).copy(
            actions = note("a", ts).actions + AgentAnswerAction.Always,
            dialog = always
        )
        val noted = items(agents, note).single()
        assertEquals(listOf("input:2", "allow", "deny", "always:3"), noted.buttons.map { it.id })
        val dontAsk = noted.buttons.last()
        assertEquals("Allow all edits during this session", dontAsk.title)
        assertFalse(dontAsk.destructive)
        assertFalse(dontAsk.written)
        assertEquals(listOf("deny", "allow"), noted.pair!!.toList().map { it.id })

        val cleared = items(agents).single()
        assertEquals(noted.copy(id = cleared.id, asOf = ts), cleared)
        val press = WatchPress.of("always:3") as WatchPress.Answer
        val agent = agents.waiting.single()
        val answer = press.to(agent, null)!!
        assertEquals(press.request(note, "n1", null).answer, answer)
        assertEquals(AgentAnswerAction.Always, answer.action)
        assertEquals("d1", answer.dialog)
        assertEquals("3", answer.option)
    }

    @Test
    fun anAnswerSettlesTheWaitItWasFor() {
        val ts = now - minute
        val macs = listOf(mac(row("a", AgentState.NeedsYou, ts, asks = true)))
        val wait = AgentWidgetWait("srv", "api", "a", ts)
        val sent = AgentWidgetAnswer.Outcome.Sent
        assertEquals(macs, macs.settled(wait.copy(ts = ts - 1), sent, now))

        val refused = macs.settled(
            wait,
            AgentWidgetAnswer.Outcome.Refused("It asks something else."),
            now
        )
        val item = items(WatchAgents(refused, now = now)).single()
        assertEquals(emptyList<Any>(), item.buttons)
        assertEquals("Waiting for you", item.headline)

        val after = WatchAgents(refused.settled(wait, sent, now), now = now)
        assertEquals(emptyList<Any>(), after.waiting)
        assertEquals(now, after.working!!.agents.single().asOf)
    }
}
