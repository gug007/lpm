package cx.lpm.mobile.core.data.widget

import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.PushClear
import cx.lpm.mobile.core.data.push.StatusIdentity
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentWidgetAnswer
import cx.lpm.mobile.core.model.AgentWidgetAsk
import cx.lpm.mobile.core.model.AgentWidgetItem
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.model.AgentWidgetRow
import cx.lpm.mobile.core.model.offers
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class AgentWidgetStoreTest {
    @get:Rule
    val dir = TemporaryFolder()

    private var refreshes = 0
    private var clock = 900L

    private fun store() = AgentWidgetStore(dir.root, { clock }) { refreshes++ }

    private fun push(status: String, ts: Long, target: String = "terminal") =
        Json.parseToJsonElement(
            """{"serverId":"mac","project":"storefront","target":"$target",""" +
                """"terminal":"Fix tax","terminalId":"t1","status":"$status",""" +
                """"ts":$ts,"key":"claude_code_1"}"""
        ).jsonObject

    private val working = AgentWidgetRow(
        project = "storefront",
        key = "claude_code_1",
        terminalId = "t1",
        title = "Fix tax",
        state = AgentState.Working,
        since = 100
    )

    @Test
    fun `a wait counts from when it began and keeps the tab's name`() {
        val store = store()
        store.apply(push("Waiting", ts = 500))
        assertEquals(
            listOf(
                AgentWidgetMac(
                    "mac",
                    listOf(working.copy(state = AgentState.NeedsYou, since = 500)),
                    seenAt = 900
                )
            ),
            store.macs.value
        )
        assertEquals(1, refreshes)
    }

    @Test
    fun `a finished turn holds at how long the work took`() {
        val store = store()
        store.publish(AgentWidgetMac("mac", listOf(working)))
        store.apply(push("Done", ts = 400))
        val done = store.macs.value.single().rows.single()
        assertEquals(AgentState.Done, done.state)
        assertEquals(100L, done.since)
        assertEquals(400L, done.until)
    }

    @Test
    fun `automations and running reports leave the list alone`() {
        val store = store()
        store.apply(push("Done", ts = 400, target = "automation"))
        store.apply(push("Running", ts = 400))
        store.apply(push("Paused", ts = 400))
        assertEquals(emptyList<AgentWidgetMac>(), store.macs.value)
        assertEquals(0, refreshes)
    }

    @Test
    fun `a long pause's notice leaves a working row as it was`() {
        val store = store()
        store.publish(AgentWidgetMac("mac", listOf(working)))
        val before = store.macs.value
        store.apply(push("Paused", ts = 400))
        assertEquals(before, store.macs.value)
    }

    @Test
    fun `a clear removes only that Mac's rows`() {
        val store = store()
        store.publish(AgentWidgetMac("mac", listOf(working)))
        store.publish(AgentWidgetMac("other", listOf(working)))
        store.apply(PushClear("mac", setOf(StatusIdentity("storefront", "claude_code_1"))))
        assertEquals(
            listOf(
                AgentWidgetMac(
                    "mac",
                    emptyList(),
                    seenAt = 900,
                    listedAt = 900,
                    cleared = mapOf(working.identity to 900L)
                ),
                AgentWidgetMac("other", listOf(working), seenAt = 900, listedAt = 900)
            ),
            store.macs.value
        )
    }

    @Test
    fun `an alert is news of its agent and not of the whole list`() {
        val store = store()
        store.publish(AgentWidgetMac("mac", listOf(working)))
        clock = 1_500
        store.apply(push("Waiting", ts = 1_400))
        val mac = store.macs.value.single()
        assertEquals(1_500L, mac.seenAt)
        assertEquals(900L, mac.listedAt)
    }

    @Test
    fun `a clear that takes no row away changes nothing`() {
        val store = store()
        store.publish(AgentWidgetMac("mac", listOf(working)))
        val clear = PushClear("mac", setOf(StatusIdentity("storefront", "claude_code_1")))
        assertTrue(store.apply(clear))
        assertFalse(store.apply(clear))
        store.publish(AgentWidgetMac("mac", listOf(working)))
        assertEquals(emptyMap<String, Long>(), store.macs.value.single().cleared)
    }

    @Test
    fun `an unchanged list isn't written again, and the rows outlive the store`() {
        store().publish(AgentWidgetMac("mac", listOf(working)))
        val reopened = store()
        reopened.publish(AgentWidgetMac("mac", listOf(working)))
        assertEquals(1, refreshes)
        reopened.remove(setOf("mac"))
        assertEquals(emptyList<AgentWidgetMac>(), store().macs.value)
    }

    @Test
    fun `leaving the app stamps an unchanged list as seen again`() {
        val store = store()
        val mac = AgentWidgetMac("mac", emptyList(), name = "MacBook Pro")
        store.publish(mac)
        clock = 1_500
        store.publish(mac)
        assertEquals(900L, store.macs.value.single().seenAt)
        store.confirm(mac)
        assertEquals(listOf(mac.copy(seenAt = 1_500, listedAt = 1_500)), store.macs.value)
        assertEquals(2, refreshes)
    }

    private fun asking(actions: String, dialog: String) = Json.parseToJsonElement(
        """{"serverId":"mac","project":"storefront","terminal":"Fix tax","terminalId":"t1",""" +
            """"status":"Waiting","ts":7,"key":"claude_code_1","actions":[$actions],""" +
            """"dialog":$dialog}"""
    ).jsonObject

    @Test
    fun `a question's push keeps its choices to answer from the widget`() {
        val store = store()
        store.apply(
            asking(
                """"pick","input"""",
                """{"id":"d1","question":"Which database?","inputKey":"3",""" +
                    """"choices":[{"key":"1","label":"Postgres"},{"key":"2","label":"SQLite"}]}"""
            )
        )
        val ask = store.macs.value[0].rows[0].ask
        assertEquals(listOf("Postgres", "SQLite"), ask?.options?.map { it.label })
        assertEquals(true, ask?.written)
        assertEquals(7L, ask?.ts)
        assertEquals(store.macs.value, store().macs.value)
    }

    @Test
    fun `a permission prompt's push offers Allow and Deny`() {
        val store = store()
        val dialog = """{"id":"d2","question":"Run this?","details":["rm -rf build"],""" +
            """"allowKey":"1"}"""
        store.apply(asking(""""allow","deny"""", dialog))
        val ask = store.macs.value[0].rows[0].ask
        assertEquals(listOf("Allow", "Deny"), ask?.options?.map { it.label })
        assertEquals("rm -rf build", ask?.details)

        store.apply(asking("", dialog))
        assertEquals(null, store.macs.value[0].rows[0].ask)
    }

    @Test
    fun `a prompt that can stop asking offers Don't ask again after Deny`() {
        val store = store()
        store.apply(
            asking(
                """"allow","deny"""",
                """{"id":"d2","allowKey":"1","always":{"key":"2",""" +
                    """"label":"Don't ask again for commands that start with `npm test`"}}"""
            )
        )
        val row = store.macs.value[0].rows[0]
        val options = row.ask!!.options
        assertEquals(
            listOf(
                AgentWidgetAsk.Action.Allow,
                AgentWidgetAsk.Action.Deny,
                AgentWidgetAsk.Action.Always
            ),
            options.map { it.action }
        )
        assertEquals("Don't ask again for commands that start with `npm test`", options[2].label)
        assertEquals(store.macs.value, store().macs.value)

        val answer = AgentWidgetAnswer.of(options[2], AgentWidgetItem("mac", row))!!
        assertTrue(store.macs.value.offers(answer))
        val sent = answer.toAgentAnswer()
        assertEquals(AgentAnswerAction.Always, sent.action)
        assertEquals("d2", sent.dialog)
        assertEquals("2", sent.option)

        store.apply(
            asking(""""allow","deny"""", """{"id":"d3","allowKey":"1","always":{"key":"2"}}""")
        )
        assertEquals(
            listOf(AgentWidgetAsk.Action.Allow, AgentWidgetAsk.Action.Deny),
            store.macs.value[0].rows[0].ask!!.options.map { it.action }
        )
    }

    @Test
    fun `an answered agent outlives the clear of its wait`() {
        val store = store()
        store.apply(asking(""""allow","deny"""", """{"id":"d2","allowKey":"1"}"""))
        val row = store.macs.value[0].rows[0]
        val answer = AgentWidgetAnswer.of(row.ask!!.options[0], AgentWidgetItem("mac", row))!!
        store.answered(answer, AgentWidgetAnswer.Outcome.Sent)
        assertEquals(AgentState.Working, store.macs.value[0].rows[0].state)
        val clear = PushClear("mac", setOf(StatusIdentity("storefront", "claude_code_1")))
        store.apply(clear)
        assertEquals(1, store.macs.value[0].rows.size)
        store.apply(clear)
        assertEquals(0, store.macs.value[0].rows.size)
    }
}
