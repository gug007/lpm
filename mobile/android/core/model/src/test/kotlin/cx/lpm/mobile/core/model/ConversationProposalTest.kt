package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The desktop's src/conversation/proposal.test.ts. */
class ConversationProposalTest {
    private fun item(json: String) =
        ConversationItem.parse(Json.parseToJsonElement(json).jsonObject)!!

    private fun proposal(state: String) = item(
        """{"id":"p1","kind":"tool","what":"other","verb":"Proposing a plan","state":"$state",""" +
            """"plan":"# Ship it\n\n1. Build\n2. Test"}"""
    )

    private fun read(id: String) = item(
        """{"id":"$id","kind":"tool","what":"read","verb":"Read","subject":"$id.ts","state":"done"}"""
    )

    private val prompt = item("""{"id":"q","kind":"prompt","text":"Plan the release"}""")

    private fun kinds(rows: List<ConversationRow>) = rows.map {
        when (it) {
            is ConversationRow.Entry, is ConversationRow.Reply -> "item"
            is ConversationRow.Proposal -> "proposal"
            is ConversationRow.Work -> "work"
            is ConversationRow.Steps -> "steps"
            else -> "other"
        }
    }

    @Test
    fun waitsOnTheReaderOnlyWhileTheTurnIsOn() {
        val state = { s: String, live: Boolean ->
            ConversationProposal.state(proposal(s).tool!!, live)
        }
        assertEquals(ConversationProposal.State.Waiting, state("running", true))
        assertEquals(ConversationProposal.State.Declined, state("running", false))
        assertEquals(ConversationProposal.State.Approved, state("done", false))
        assertEquals(ConversationProposal.State.Declined, state("failed", true))
    }

    @Test
    fun holdsALongPlanToItsStart() {
        assertFalse(ConversationProposal.held("a\nb\nc"))
        assertTrue(ConversationProposal.held((1..12).joinToString("\n") { "$it. step" }))
    }

    private fun gist(plan: String) = ConversationProposal.gist(plan) { it.replace("`", "") }

    @Test
    fun namesThePlanByItsFirstWordsAndCountsItsSteps() {
        assertEquals(
            ConversationProposal.Gist("Ship v2", 2),
            gist("# Ship `v2`\n\nWhy.\n\n1. Build\n   1. Lint\n2. Test")
        )
        assertEquals("Build", gist("1. Build\n2. Test").title)
    }

    @Test
    fun leavesOutATitlesOwnWordForAPlan() {
        assertEquals("ship it", gist("# Plan: ship it").title)
        assertEquals("Ship it.", gist("## Implementation plan\n\nShip it.").title)
        assertEquals("Planner fixes", gist("# Planner fixes").title)
    }

    @Test
    fun countsNoStepsWhereTheNumbersStartOverOrSitInACodeBlock() {
        assertEquals(0, gist("# Ship it\n1. Build\n2. Test\n\n## Later\n1. Tidy").steps)
        assertEquals(0, gist("# Ship it\n```\n1. a\n2. b\n```").steps)
        assertEquals("", gist("").title)
    }

    @Test
    fun standsUnderItsPromptOutOfTheFinishedTurnsFold() {
        val items = listOf(
            prompt,
            read("r1"),
            read("r2"),
            proposal("done"),
            item(
                """{"id":"e1","kind":"tool","what":"edit","verb":"Edited","subject":"a.ts","state":"done"}"""
            ),
            item("""{"id":"a","kind":"text","text":"Shipped."}""")
        )
        val rows = ConversationRow.rows(items)
        assertEquals(listOf("item", "proposal", "work", "item"), kinds(rows))
        assertFalse((rows[2] as ConversationRow.Work).work.rows.any { it.holds("p1") })
    }

    @Test
    fun isARowOfItsOwnInTheLiveTurn() {
        val items = listOf(prompt, read("r1"), read("r2"), proposal("running"))
        assertEquals(
            listOf("item", "steps", "proposal"),
            kinds(ConversationRow.rows(items, live = true))
        )
    }
}
