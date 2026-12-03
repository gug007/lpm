package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationMeter
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationUsage
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationMeterState
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** Subagents sent off together, an edit's diff card, a reply's line and the context meter. */
@RunWith(RobolectricTestRunner::class)
class ConversationGroupsUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val details = mutableStateMapOf<String, ConversationDetail>()

    private fun entry(json: String) =
        ConversationItem.parse(Json.parseToJsonElement(json).jsonObject)!!

    private fun show(
        items: List<ConversationItem>,
        live: Boolean,
        meter: ConversationMeter? = null,
        parts: List<ConversationPart> = emptyList()
    ) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationScreen(
                state = ConversationUiState(
                    items = items,
                    rows = ConversationRow.rows(items, live),
                    loaded = true,
                    compacted = "c"
                ),
                background = Color.Black,
                actions = ConversationActions(
                    onLoadDetail = {
                        events += "detail ${it.id}"
                        details[it.id] = ConversationDetail.Parts(parts)
                    },
                    detail = { details[it.id] },
                    onOpenPath = { events += "open $it" }
                ),
                meter = ConversationMeterState(meter = meter)
            )
        }
    }

    private fun agent(id: String, state: String) = entry(
        """{"id":"$id","kind":"tool","what":"other","verb":"Ran","subject":"Look in $id",""" +
            """"state":"$state","agent":{"kind":"explore","steps":3}}"""
    )

    @Test
    fun `subagents sent off together share one card, a line each`() {
        show(
            listOf(
                entry("""{"id":"p","kind":"prompt","text":"Fix it"}"""),
                agent("a1", "done"),
                agent("a2", "failed")
            ),
            live = true
        )
        compose.onNodeWithText("2 agents · 1 failed").assertExists()
        compose.onNodeWithContentDescription("Done, Look in a1, Explore, 3 steps").performClick()
        compose.waitForIdle()
        assertEquals(listOf("detail a1"), events)
    }

    @Test
    fun `an edit's change opens under its file, with unchanged lines folded`() {
        val diff = listOf("@@ -1,7 +1,7 @@", " a", " b", " c", "-d", "+D", " e", " f", " g")
        show(
            listOf(
                entry("""{"id":"p","kind":"prompt","text":"Fix it"}"""),
                entry(
                    """{"id":"e","kind":"tool","what":"edit","verb":"Edited","subject":"a.ts",""" +
                        """"path":"/p/src/a.ts","added":1,"removed":1,"state":"done"}"""
                )
            ),
            live = true,
            parts = listOf(
                ConversationPart("File", ConversationPart.Style.Code, "/p/src/a.ts"),
                ConversationPart("Diff", ConversationPart.Style.Diff, diff.joinToString("\n"))
            )
        )
        compose.onNodeWithContentDescription("Done, Edited a.ts, 1 added, 1 removed").performClick()
        compose.onNodeWithText("Open").performClick()
        compose.onNodeWithContentDescription("Copy Path").assertExists()
        compose.onNodeWithText("Open File").assertDoesNotExist()
        compose.onNodeWithText("/p/src/a.ts").assertDoesNotExist()
        compose.onNodeWithText("+ D").assertExists()
        compose.onNodeWithText("  a").assertDoesNotExist()
        compose.onAllNodesWithText("⋯ 2 unchanged lines")[0].performClick()
        compose.onNodeWithText("  a").assertExists()
        assertEquals(listOf("detail e", "open /p/src/a.ts"), events)
    }

    @Test
    fun `a finished turn's reply says what it ran on, and the newest compaction how full it is`() {
        show(
            listOf(
                entry(
                    """{"id":"p","kind":"prompt","text":"Fix it",""" +
                        """"turn":{"model":"claude-fable-5-2","effort":"high"}}"""
                ),
                entry("""{"id":"c","kind":"notice","text":"Compacted","notice":"compacted"}"""),
                entry("""{"id":"t","kind":"text","text":"Fixed."}""")
            ),
            live = false,
            meter = ConversationMeter(ConversationUsage(61_234, 200_000, 70), "claude")
        )
        compose.onNodeWithText("Fable 5.2 · High").assertExists()
        compose.onNodeWithText("70% left now").performClick()
        compose.onNodeWithText("61k of 200k tokens used").assertExists()
        compose.onNodeWithText("Claude compacts the conversation on its own when context runs low.")
            .assertExists()
    }
}
