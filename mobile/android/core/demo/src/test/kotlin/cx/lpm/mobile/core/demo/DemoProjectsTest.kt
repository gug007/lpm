package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class DemoProjectsTest {
    @Test
    fun projectsMatchTheSeed() = runTest {
        val demo = DemoHarness(this)
        val projects = demo.request("projects").single("projects").dictList("projects")

        assertEquals(
            listOf(
                "storefront",
                "api-gateway",
                "mobile-app",
                "blog",
                "design-system",
                "photo-sorter-sync"
            ),
            projects.map { it.string("name") }
        )
        val storefront = projects[0]
        assertEquals(true, storefront.bool("running"))
        assertEquals(
            listOf("web", "api"),
            storefront.dictList("services").map {
                it.string("name")
            }
        )
        assertEquals(
            listOf(3000L, 4000L, 0L),
            storefront.dictList("allServices").map { it.long("port") }
        )
        assertEquals(
            listOf("Test", "Lint", "Fix tests", "Review", "Review"),
            storefront.dictList("actions").map { it.string("label") }
        )
        assertEquals(
            "🚀 Release · v2.4.1 · 3d ago",
            projects[1].dictList("actions")[1].string("label")
        )
        assertEquals(listOf("work", "default"), projects[2].strings("claudeAccounts"))
        assertEquals("work", projects[4].string("claudeAccount"))
        assertEquals(false, projects[4].bool("autoPull"))
    }

    @Test
    fun servicesReportPanesForRunningOnes() = runTest {
        val demo = DemoHarness(this)
        val services = demo.request("services", "project" to "storefront").single("services")
            .dictList("services")

        assertEquals(listOf(true, true, false), services.map { it.bool("running") })
        assertEquals(listOf(0L, 1L, null), services.map { it.long("paneIndex") })
    }

    @Test
    fun sidebarHoldsTheClientWorkFolder() = runTest {
        val demo = DemoHarness(this)
        val sidebar = demo.request("sidebar").single("sidebar")

        assertEquals(
            listOf(
                "storefront",
                "api-gateway",
                "mobile-app",
                "group:client-work",
                "photo-sorter-sync"
            ),
            sidebar.strings("order")
        )
        val folder = sidebar.dictList("groups").single()
        assertEquals("Client Work", folder.string("name"))
        assertEquals(listOf("blog", "design-system"), folder.strings("members"))
    }

    @Test
    fun startBringsServicesUpOnTimers() = runTest {
        val demo = DemoHarness(this)
        demo.send("start", "name" to "api-gateway", "profile" to "")
        demo.advance(0.7)
        assertTrue(demo.pushed.isEmpty())

        demo.advance(0.1)
        assertEquals(listOf(800L to "projects-changed"), demo.pushed.map { it.at to it.t })
        demo.advance(0.8)
        assertEquals(
            listOf("projects-changed", "status-changed", "projects-changed"),
            demo.pushed.map { it.t }
        )
        val gateway = demo.request("projects").single("projects").dictList("projects")[1]
        assertEquals(true, gateway.bool("running"))
        assertEquals(listOf("server"), gateway.dictList("services").map { it.string("name") })
    }

    @Test
    fun duplicateStreamsEachCopy() = runTest {
        val demo = DemoHarness(this)
        val frames = demo.exchange(
            3.0,
            "duplicate",
            "name" to "storefront",
            "count" to 2,
            "labels" to listOf("", "Feature X")
        )

        assertEquals(
            listOf(
                700L to "duplicateProgress",
                700L to "projects-changed",
                1400L to "duplicateProgress"
            ),
            frames.take(3).map { it.at to it.t }
        )
        val done = frames.single("duplicate")
        assertEquals(listOf("storefront-2", "feature-x"), done.strings("names"))
        val copy = demo.request("projects").single("projects").dictList("projects")
            .first { it.string("name") == "feature-x" }
        assertEquals("storefront", copy.string("parentName"))
        assertEquals("Feature X", copy.string("label"))
        assertFalse(copy.bool("running")!!)
    }

    @Test
    fun copiesRunOnTheirOwnPortsOnceTheOriginalSaysSo() = runTest {
        val demo = DemoHarness(this)
        demo.exchange(3.0, "duplicate", "name" to "storefront", "count" to 2)
        fun project(name: String) = demo.request("projects").single("projects")
            .dictList("projects").first { it.string("name") == name }
        assertEquals(null, project("storefront-2").long("copyPorts"))

        val reply = demo.exchange(0.2, "setCopyPorts", "project" to "storefront-3", "step" to 100)
        assertEquals(listOf("setCopyPorts", "projects-changed"), reply.map { it.t })
        assertEquals(true, reply.single("setCopyPorts").bool("ok"))
        assertEquals(100L, project("storefront").long("copyPorts"))
        assertEquals(null, project("storefront").long("portOffset"))
        val copy = project("storefront-3")
        assertEquals(200L, copy.long("portOffset"))
        assertEquals(
            listOf(
                Triple(3200L, 3000L, "web"),
                Triple(4200L, 4000L, "api"),
                Triple(0L, null, "worker")
            ),
            copy.dictList("allServices").map {
                Triple(it.long("port"), it.long("configPort"), it.string("name"))
            }
        )
        val running = demo.request("services", "project" to "storefront-3").single("services")
        assertEquals(listOf(3200L, 4200L, 0L), running.dictList("services").map { it.long("port") })

        // A copy of a copy is the original's, on the lowest slot left.
        demo.send("remove", "name" to "storefront-2")
        demo.exchange(3.0, "duplicate", "name" to "storefront-3", "count" to 1)
        val next = demo.request("projects").single("projects").dictList("projects")
            .last { it.string("parentName") == "storefront" }
        assertEquals(100L, next.long("portOffset"))

        val off = demo.exchange(0.2, "setCopyPorts", "project" to "storefront", "step" to null)
        assertEquals(true, off.single("setCopyPorts").bool("ok"))
        assertEquals(null, project("storefront-3").long("copyPorts"))
        assertEquals(3000L, project("storefront-3").dictList("allServices")[0].long("port"))

        val bad = demo.request("setCopyPorts", "project" to "storefront", "step" to 0)
        assertEquals(
            "0 can't be a step between copies' ports",
            bad.single("setCopyPorts").string("error")
        )
    }

    @Test
    fun theScriptsCopiesRunAreKeptWithTheOriginal() = runTest {
        val demo = DemoHarness(this)
        demo.exchange(3.0, "duplicate", "name" to "storefront", "count" to 1)
        val saved = demo.request(
            "setCopyScripts",
            "project" to "storefront-2",
            "setup" to " npm run db:create ",
            "cleanup" to ""
        )
        assertEquals(true, saved.single("setCopyScripts").bool("ok"))
        val read = demo.request("copyScripts", "project" to "storefront").single("copyScripts")
        assertEquals(
            mapOf(
                "setup" to mapOf("command" to "npm run db:create", "repo" to "", "held" to false),
                "cleanup" to mapOf("command" to "", "repo" to "", "held" to false)
            ),
            read["scripts"]
        )
        val missing = demo.request("copyScripts", "project" to "nope").single("copyScripts")
        assertEquals("That project isn't available.", missing.string("error"))
    }

    @Test
    fun createProjectRejectsADuplicateName() = runTest {
        val demo = DemoHarness(this)
        val reply = demo.request("createProject", "name" to "storefront").single("createProject")

        assertEquals(false, reply.bool("ok"))
        assertEquals("A project named “storefront” already exists.", reply.string("error"))
    }
}
