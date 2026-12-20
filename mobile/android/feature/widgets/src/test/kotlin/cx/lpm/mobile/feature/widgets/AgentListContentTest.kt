package cx.lpm.mobile.feature.widgets

import android.content.Context
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.glance.testing.unit.assertHasClickAction
import androidx.glance.testing.unit.assertHasNoClickAction
import androidx.glance.testing.unit.hasContentDescription
import androidx.glance.testing.unit.hasText
import androidx.glance.testing.unit.hasTextEqualTo
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentWidgetAnswer
import cx.lpm.mobile.core.model.AgentWidgetAsk
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.model.AgentWidgetRow
import cx.lpm.mobile.core.model.agentWidgetItems
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class AgentListContentTest {
    private val context = ApplicationProvider.getApplicationContext<Context>()
    private val minute = 60_000L
    private val now = 10 * minute

    private fun row(title: String, state: AgentState, since: Long, until: Long? = null) =
        AgentWidgetRow(
            project = "storefront",
            key = title,
            terminalId = "t",
            title = title,
            state = state,
            since = since,
            until = until
        )

    private val agents = listOf(
        AgentWidgetMac(
            "mac",
            listOf(
                row("Migrate cart store", AgentState.NeedsYou, since = 0),
                row("Write e2e tests", AgentState.Working, since = 7 * minute),
                row("Cart badge", AgentState.Done, since = 0, until = 4 * minute)
            )
        )
    )

    private val quiet = listOf(
        AgentWidgetMac("mac", emptyList(), name = "MacBook Pro", seenAt = now - 2 * minute)
    )

    @Test
    fun `medium lists each tab with its state's mark and how long it has been at it`() =
        runWidgetTest {
            setAppWidgetSize(DpSize(340.dp, 160.dp))
            setContext(context)
            provideComposable { AgentListContent(agents, now) }

            onNode(hasText("Agents")).assertExists()
            onNode(hasText("1 need you")).assertExists()
            onNode(hasContentDescription("1 running")).assertExists()
            onNode(hasText("1 done")).assertExists()
            onNode(hasText("Migrate cart store")).assertExists()
            onNode(hasText("10m")).assertExists()
            onNode(hasContentDescription("Write e2e tests")).assertExists()
            onNode(hasText("3m")).assertExists()
            onNode(hasText("Cart badge")).assertExists()
            onNode(hasText("4m")).assertExists()
        }

    @Test
    fun `small shows the count instead of the summary`() = runWidgetTest {
        setAppWidgetSize(DpSize(160.dp, 160.dp))
        setContext(context)
        provideComposable { AgentListContent(agents, now) }

        onNode(hasTextEqualTo("3")).assertExists()
        onAllNodes(hasText("1 need you")).assertCountEquals(0)
    }

    @Test
    fun `with no Mac it asks to pair one`() = runWidgetTest {
        setAppWidgetSize(DpSize(340.dp, 160.dp))
        setContext(context)
        provideComposable { AgentListContent(emptyList(), now) }

        onNode(hasText("Pair your computer")).assertExists()
        onNode(hasText("Scan the code in lpm on your computer to follow your agents from here."))
            .assertExists()
        onNode(hasTextEqualTo("Pair")).assertExists()
    }

    @Test
    fun `medium with nothing running names the Mac and when it last heard from it`() =
        runWidgetTest {
            setAppWidgetSize(DpSize(340.dp, 160.dp))
            setContext(context)
            provideComposable { AgentListContent(quiet, now) }

            onNode(hasText("All quiet")).assertExists()
            onNode(hasText("MacBook Pro")).assertExists()
            onNode(hasText("Updated 2m ago")).assertExists()
        }

    @Test
    fun `small with nothing running says where`() = runWidgetTest {
        setAppWidgetSize(DpSize(160.dp, 160.dp))
        setContext(context)
        provideComposable {
            AgentListContent(quiet + AgentWidgetMac("studio", emptyList()), now)
        }

        onNode(hasText("Nothing running on your Macs")).assertExists()
        onAllNodes(hasText("Updated 2m ago")).assertCountEquals(0)
    }

    private fun asking(ask: AgentWidgetAsk) = listOf(
        AgentWidgetMac(
            "mac",
            agents[0].rows.map { if (it.state == AgentState.NeedsYou) it.copy(ask = ask) else it }
        )
    )

    private val question = AgentWidgetAsk(
        id = "d",
        ts = 0,
        question = "Update the cart badge?",
        options = listOf(
            AgentWidgetAsk.Option(AgentWidgetAsk.Action.Pick, "1", "Yes, update it"),
            AgentWidgetAsk.Option(AgentWidgetAsk.Action.Pick, "2", "Not now")
        ),
        written = true
    )

    @Test
    fun `large opens the first agent's question with its answers`() = runWidgetTest {
        setAppWidgetSize(DpSize(340.dp, 380.dp))
        setContext(context)
        provideComposable { AgentListContent(asking(question), now) }

        onNode(hasText("Update the cart badge?")).assertExists()
        onNode(hasContentDescription("Option 1: Yes, update it")).assertExists()
            .assertHasClickAction()
        onNode(hasContentDescription("Option 2: Not now")).assertExists()
        onNode(hasText("Open the chat to type an answer")).assertExists()
        onNode(hasText("Cart badge")).assertExists()
    }

    @Test
    fun `medium keeps to the rows`() = runWidgetTest {
        setAppWidgetSize(DpSize(340.dp, 160.dp))
        setContext(context)
        provideComposable { AgentListContent(asking(question), now) }

        onAllNodes(hasText("Update the cart badge?")).assertCountEquals(0)
    }

    @Test
    fun `an answer on its way can't be pressed twice`() = runWidgetTest {
        setAppWidgetSize(DpSize(340.dp, 380.dp))
        setContext(context)
        val macs = asking(question)
        val item = agentWidgetItems(macs).first()
        val sending = AgentWidgetAnswer.of(question.options[0], item)
        provideComposable {
            AgentListContent(macs, now, WidgetAnswering(sending = sending))
        }

        onNode(hasText("Sending…")).assertExists()
        onNode(hasContentDescription("Option 1: Yes, update it")).assertHasNoClickAction()
    }

    @Test
    fun `each option's press is its own, as is the chat's`() {
        val item = agentWidgetItems(asking(question)).first()
        listOf(false, true).forEach { locked ->
            val presses = question.options.map { context.answerIntent(it, item, locked)!! }
            val taps = presses + openIntent(context, item)
            taps.forEachIndexed { i, tap ->
                taps.drop(i + 1).forEach { assertFalse(tap.filterEquals(it)) }
            }
            assertEquals(
                question.options.map { it.key },
                presses.map { WidgetAnswerExtra.from(it)?.option }
            )
        }
    }

    @Test
    fun `a permission prompt shows its command over Deny and Allow`() = runWidgetTest {
        setAppWidgetSize(DpSize(340.dp, 380.dp))
        setContext(context)
        val ask = question.copy(
            question = "Run this command?",
            details = "npm test",
            options = listOf(
                AgentWidgetAsk.Option(AgentWidgetAsk.Action.Allow, "1", "Allow"),
                AgentWidgetAsk.Option(AgentWidgetAsk.Action.Deny, "", "Deny")
            ),
            written = false
        )
        provideComposable { AgentListContent(asking(ask), now) }

        onNode(hasText("npm test")).assertExists()
        onNode(hasTextEqualTo("Allow")).assertExists()
        onNode(hasTextEqualTo("Deny")).assertExists()
    }

    private val dontAsk = question.copy(
        question = "Run this command?",
        details = "npm test",
        options = listOf(
            AgentWidgetAsk.Option(AgentWidgetAsk.Action.Allow, "1", "Allow"),
            AgentWidgetAsk.Option(AgentWidgetAsk.Action.Deny, "", "Deny"),
            AgentWidgetAsk.Option(
                AgentWidgetAsk.Action.Always,
                "2",
                "Don't ask again for `npm test` commands"
            )
        ),
        written = false
    )

    @Test
    fun `a prompt that can stop asking offers Don't ask again under Deny and Allow`() =
        runWidgetTest {
            setAppWidgetSize(DpSize(340.dp, 380.dp))
            setContext(context)
            provideComposable { AgentListContent(asking(dontAsk), now) }

            onNode(hasTextEqualTo("Allow")).assertExists()
            onNode(hasTextEqualTo("Deny")).assertExists()
            onNode(hasTextEqualTo("Don't ask again for `npm test` commands")).assertExists()
        }

    @Test
    fun `Don't ask again sends its own key and takes a button's room`() {
        val item = agentWidgetItems(asking(dontAsk)).first()
        val press = context.answerIntent(dontAsk.options[2], item, locked = false)!!
        val answer = WidgetAnswerExtra.from(press)!!
        assertEquals(AgentWidgetAsk.Action.Always, answer.action)
        assertEquals("2", answer.option)
        assertFalse(press.filterEquals(context.answerIntent(dontAsk.options[0], item, false)!!))

        val plain = dontAsk.copy(options = dontAsk.options.take(2))
        val fits = { ask: AgentWidgetAsk ->
            AgentAskFit.of(context, ask, others = 8, heightDp = 340f, widthDp = 308f).rows
        }
        assertTrue(fits(dontAsk) < fits(plain))
    }

    @Test
    fun `a short large widget gives up rows, then answers the chat also has`() {
        val many = question.copy(
            options = (1..5).map {
                AgentWidgetAsk.Option(AgentWidgetAsk.Action.Pick, "$it", "Answer $it")
            }
        )
        val tall = AgentAskFit.of(context, question, others = 8, heightDp = 340f, widthDp = 308f)
        assertEquals(false, tall.compact)
        assertTrue(tall.rows in 2..6)
        val short = AgentAskFit.of(context, many, others = 8, heightDp = 190f, widthDp = 308f)
        assertEquals(0, short.rows)
        assertTrue(short.options in 1..3)
    }
}
