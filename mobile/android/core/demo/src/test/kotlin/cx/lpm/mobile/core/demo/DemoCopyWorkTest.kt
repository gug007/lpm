package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class DemoCopyWorkTest {
    private fun DemoHarness.copy() {
        exchange(5.0, "duplicate", "name" to "storefront", "count" to 1, "reqId" to "1")
    }

    @Test
    fun `a copy merges once`() = runTest {
        val demo = DemoHarness(this)
        demo.copy()
        val world = demo.server.world
        world.git["storefront-2"]!!.ahead = world.git["storefront"]!!.ahead + 2
        fun commits() = demo.request("copyMerge", "project" to "storefront-2")
            .single("copyMerge").sub("merge").int("commits")
        assertEquals(2, commits())
        demo.exchange(1.0, "copyMergeInto", "project" to "storefront-2").single("copyMergeInto")
        assertEquals(0, commits())
        assertTrue(demo.request("copyMerge", "project" to "storefront").isEmpty())
    }

    @Test
    fun `the original's setup script prints as it runs, and is through a little later`() = runTest {
        val demo = DemoHarness(this)
        demo.request(
            "setCopyScripts",
            "project" to "storefront",
            "setup" to "make db",
            "cleanup" to ""
        )
        demo.copy()
        fun setup() = demo.server.world.project("storefront-2")?.setup
        fun output() = demo.request("copySetupOutput", "project" to "storefront-2")
            .single("copySetupOutput").string("output")
        assertEquals("make db", setup()?.string("command"))
        assertTrue(output().orEmpty().startsWith("$ make db"))
        demo.clear()
        demo.advance(8.0)
        assertTrue(demo.pushed.any { it.t == "copySetupMore" })
        assertTrue(output().orEmpty().contains("Running 14 migrations"))
        demo.advance(8.0)
        assertNull(setup())
        assertNull(output())
    }

    @Test
    fun `Stop ends it at once`() = runTest {
        val demo = DemoHarness(this)
        demo.request(
            "setCopyScripts",
            "project" to "storefront",
            "setup" to "make db",
            "cleanup" to ""
        )
        demo.copy()
        assertNotNull(demo.server.world.project("storefront-2")?.setup)
        demo.request("stopCopySetup", "project" to "storefront-2").single("stopCopySetup")
        assertNull(demo.server.world.project("storefront-2")?.setup)
    }
}
