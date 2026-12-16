package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class DemoRunAfterTest {
    private fun DemoHarness.options(project: String, action: String): List<Dict> =
        exchange(0.4, "runAfterOptions", "project" to project, "action" to action)
            .single("runAfterOptions")
            .dictList("options")

    private fun DemoHarness.waits(): List<Dict> =
        exchange(0.2, "runAfterList").single("runAfter").dictList("waits")

    @Test
    fun storefrontCanWaitForItsFailingCi() = runTest {
        val demo = DemoHarness(this)
        val ci = demo.options("storefront", "lint").first()
        assertEquals("ciPassed", ci.string("on"))
        assertEquals("CI passes on feat/checkout-redesign", ci.string("label"))
        assertEquals("1 failed", ci.string("now"))
        assertEquals(false, ci.bool("disabled"))

        val passed = demo.options("api-gateway", "test").first()
        assertEquals("ciPassed", passed.string("on"))
        assertEquals("passed", passed.string("now"))
        assertEquals(true, passed.bool("disabled"))
        assertTrue(demo.options("blog", "new-post").isEmpty())
    }

    @Test
    fun oneWaitPerActionUntilItsEnded() = runTest {
        val demo = DemoHarness(this)
        fun arm(target: String) = demo.exchange(
            0.2,
            "runAfterArm",
            "project" to "storefront",
            "action" to "lint",
            "on" to "ciPassed",
            "target" to target,
            "label" to "CI passes on $target",
            "chip" to "after CI"
        )
        assertEquals(listOf("runAfterArm", "runAfter"), arm("main").map { it.t })
        arm("feat/checkout-redesign")
        assertEquals(listOf("feat/checkout-redesign"), demo.waits().map { it.string("target") })

        val ended = demo.exchange(
            0.2,
            "runAfterCancel",
            "project" to "storefront",
            "action" to "lint"
        )
        assertEquals(listOf("runAfter", "runAfterCancel"), ended.map { it.t })
        assertTrue(demo.waits().isEmpty())
    }
}
