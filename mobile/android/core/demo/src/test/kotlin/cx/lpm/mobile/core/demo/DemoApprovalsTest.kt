package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The two yeses the agent in api-gateway stops for; IosParityTest has the approved run. */
@OptIn(ExperimentalCoroutinesApi::class)
class DemoApprovalsTest {
    private fun DemoHarness.sent(): DemoHarness = apply {
        send("in", "id" to AGENT_AT_WORK, "d" to "Go on\r")
        advance(1.2)
    }

    private fun DemoHarness.dialog(): Dict =
        request("agentDialog", "project" to "api-gateway", "terminalId" to AGENT_AT_WORK)
            .single("agentDialog")

    private fun DemoHarness.answer(option: String, vararg more: Pair<String, Any?>): Dict {
        val asked = dialog()
        return exchange(
            1.3,
            "answerAgent",
            "project" to "api-gateway",
            "terminalId" to AGENT_AT_WORK,
            "key" to asked["key"],
            "ts" to asked["ts"],
            "dialog" to asked.sub("dialog").string("id"),
            "option" to option,
            *more
        ).single("answerAgent")
    }

    private fun DemoHarness.step(name: String): Dict =
        server.world.conversations.getValue(AGENT_AT_WORK)
            .single { it["id"] == "$AGENT_AT_WORK/$name" }

    @Test
    fun aRefusalWithWordsIsNotedOnItsStepAndTheAgentLeavesItOut() = runTest {
        val demo = DemoHarness(this).sent()
        assertEquals("1 of 2", demo.dialog().sub("dialog").string("place"))
        demo.answer("3", "action" to "input", "text" to "Not yet")
        assertEquals("failed", demo.step("migrate").string("state"))
        assertEquals("denied · Not yet", demo.step("migrate").string("note"))
        assertEquals("2 of 2", demo.dialog().sub("dialog").string("place"))
        demo.answer("1", "action" to "pick")
        demo.advance(3.0)
        val said = demo.server.world.conversations.getValue(AGENT_AT_WORK).last()
        assertEquals(LEFT_OUT, said.string("text"))
        assertEquals("done", demo.step("vet").string("state"))
        assertNull(demo.dialog().dict("dialog"))
    }

    @Test
    fun stoppingTheTurnTakesTheQuestionAway() = runTest {
        val demo = DemoHarness(this).sent()
        demo.send("in", "id" to AGENT_AT_WORK, "d" to "\u001b")
        demo.advance(5.0)
        assertNull(demo.dialog().dict("dialog"))
        assertEquals("running", demo.step("migrate").string("state"))
    }
}
