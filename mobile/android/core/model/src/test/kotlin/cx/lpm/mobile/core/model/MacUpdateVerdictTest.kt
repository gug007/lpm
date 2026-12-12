package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Whether now is a good time to update the Mac: what the phone reads from it, and the
 * verdict, offer and review it says, word for word as the desktop does.
 */
class MacUpdateVerdictTest {
    private fun obj(json: String): JsonObject = Json.parseToJsonElement(json).jsonObject

    private fun stop(name: String, agents: Int = 0, terminals: Int = 0) =
        RestartImpact.Stop(name, name, agents, terminals)

    private fun wait(action: String, project: String = "web") =
        RestartImpact.Wait(project, project, action)

    private val and: (List<String>) -> String = {
        if (it.size < 2) {
            it.joinToString()
        } else {
            it.dropLast(1).joinToString(", ") + " and " + it.last()
        }
    }

    @Test
    fun readsWhatTheRestartWouldDo() {
        val check = MacUpdateCheck.parse(
            obj(
                """{"ok":true,"currentVersion":"0.6.10","latestVersion":"0.6.12","updateAvail":true,
                "keepsAgents":true,"phase":"idle","progress":-1,
                "restart":{"keeps":2,"stops":[{"project":"api","name":"API","agents":1,"terminals":2}],
                           "waits":[{"project":"web","name":"Web","action":"test"}],"hosting":false},
                "scheduled":{"version":"0.6.12","stable":true,"waiting":"1 agent in api"},
                "landed":{"from":"0.6.9","to":"0.6.10","restart":{"kept":3,"stopped":1,"ended":0,"actions":2}}}"""
            )
        )
        val restart = check.restart!!
        assertEquals(2, restart.keeps)
        assertEquals(listOf(RestartImpact.Stop("api", "API", 1, 2)), restart.stops)
        assertEquals(listOf(RestartImpact.Wait("web", "Web", "test")), restart.waits)
        assertFalse(restart.hosting)
        assertEquals(ScheduledUpdate("0.6.12", waiting = "1 agent in api"), check.scheduled)
        assertEquals("0.6.10", check.landed?.to)
        assertEquals(LandedUpdate.Outcome(3, 1, 0, 2), check.landed?.restart)
    }

    @Test
    fun anOlderMacSaysNothingOfIt() {
        val check = MacUpdateCheck.parse(obj("""{"ok":true,"keepsAgents":true,"scheduled":null}"""))
        assertNull(check.restart)
        assertNull(check.scheduled)
        assertNull(check.landed)
        assertTrue(check.keepsAgents)
        assertTrue(RestartImpact.parse(obj("""{"keeps":1}""")).hosting)
        assertNull(ScheduledUpdate.parse(obj("""{"waiting":""}""")))
        assertNull(LandedUpdate.parse(obj("""{"from":"0.6.9"}""")))
    }

    @Test
    fun theWorstComesFirst() {
        assertEquals(UpdateVerdict.Calm, RestartImpact().verdict)
        assertEquals(UpdateVerdict.Safe, RestartImpact(keeps = 2).verdict)
        assertEquals(
            UpdateVerdict.Waits,
            RestartImpact(keeps = 2, waits = listOf(wait("test"))).verdict
        )
        val both = RestartImpact(
            stops = listOf(stop("api", terminals = 1)),
            waits = listOf(wait("test"))
        )
        assertEquals(UpdateVerdict.Stops, both.verdict)
    }

    @Test
    fun theOfferSaysWhetherNowIsAGoodTime() {
        assertEquals("", RestartImpact().line)
        assertEquals("Safe now · 1 agent keeps running", RestartImpact(keeps = 1).line)
        assertEquals("Safe now · 3 agents keep running", RestartImpact(keeps = 3).line)
        assertEquals(
            "Waits for Run Tests · then installs",
            RestartImpact(waits = listOf(wait("Run Tests"))).line
        )
        assertEquals(
            "Waits for 2 actions · then installs",
            RestartImpact(waits = listOf(wait("a"), wait("b"))).line
        )
        assertEquals(
            "1 agent would stop · api",
            RestartImpact(stops = listOf(stop("api", agents = 1))).line
        )
        assertEquals(
            "1 agent and 1 terminal would stop · api",
            RestartImpact(stops = listOf(stop("api", agents = 1, terminals = 1))).line
        )
        assertEquals(
            "3 agents would stop · 2 projects",
            RestartImpact(stops = listOf(stop("api", agents = 2), stop("web", agents = 1))).line
        )
        assertEquals(
            "2 terminals would stop · api",
            RestartImpact(stops = listOf(stop("api", terminals = 2))).line
        )
    }

    @Test
    fun onlyWorkThatFinishesCanBeWaitedFor() {
        assertFalse(RestartImpact(stops = listOf(stop("api", terminals = 2))).canWait)
        assertTrue(RestartImpact(stops = listOf(stop("api", agents = 1, terminals = 2))).canWait)
        assertTrue(RestartImpact(waits = listOf(wait("test"))).canWait)
    }

    @Test
    fun theReviewSaysWhatWouldStop() {
        val impact = RestartImpact(
            keeps = 1,
            stops = listOf(stop("api", agents = 1, terminals = 1), stop("web", terminals = 2))
        )
        assertEquals("Updating now stops 1 agent and 3 terminals", impact.reviewTitle)
        assertEquals(
            "lpm restarts on Studio, and these terminals don't keep running through it: " +
                "api (1 agent, 1 terminal) and web (2 terminals). Agents there stop " +
                "mid-task, and other programs end. They were opened before “Keep agents " +
                "running when lpm quits” was on; new terminals keep running.\n\n" +
                "1 agent keeps running through the restart, and so do services.",
            impact.reviewMessage("Studio", and)
        )

        val off = RestartImpact(
            stops = listOf(stop("api", agents = 2)),
            waits = listOf(wait("Run Tests")),
            hosting = false
        )
        assertEquals(
            "lpm restarts on Studio, and these terminals don't keep running through it: " +
                "api (2 agents). Agents there stop mid-task, and other programs end. " +
                "“Keep agents running when lpm quits” is off in Settings › Agents on Studio.\n\n" +
                "Run Tests runs inside lpm, so the restart stops it.\n\n" +
                "Services keep running through the restart.",
            off.reviewMessage("Studio", and)
        )
    }

    @Test
    fun theReviewSaysWhichActionsStop() {
        val one = RestartImpact(keeps = 3, waits = listOf(wait("Run Tests")))
        assertEquals("Run Tests is still running", one.reviewTitle)
        assertEquals(
            "Run Tests runs inside lpm, so the restart stops it.\n\n" +
                "3 agents keep running through the restart, and so do services.",
            one.reviewMessage("Studio", and)
        )

        val two = RestartImpact(waits = listOf(wait("Run Tests"), wait("Build")))
        assertEquals("2 actions are still running", two.reviewTitle)
        assertTrue(
            two.reviewMessage("Studio", and)
                .startsWith("Run Tests and Build run inside lpm, so the restart stops them.")
        )

        val copies = RestartImpact(
            waits = listOf(wait("Run Tests", "web"), wait("Run Tests", "web-2"))
        )
        assertTrue(
            copies.reviewMessage("Studio", and)
                .startsWith("Run Tests in web and Run Tests in web-2 run inside lpm")
        )
    }

    @Test
    fun anActionReadsAsItsButtonName() {
        val projects = listOf(
            Project.parse(
                obj(
                    """{"name":"web","actions":[{"name":"test","label":"Run Tests"},
                    {"name":"ship","children":[{"name":"release",
                    "label":"Release · v2.4.1 · 3d ago","emoji":"🚀"}]}]}"""
                )
            )
        )
        val impact = RestartImpact(
            waits = listOf(wait("test"), wait("release"), wait("lint"), wait("test", "api"))
        )
        assertEquals(
            listOf("Run Tests", "🚀 Release", "lint", "test"),
            impact.labeled(projects).waits.map { it.action }
        )
    }

    @Test
    fun aWaitingInstallSaysWhatItWaitsFor() {
        assertEquals(
            "Waiting for 1 agent in api",
            ScheduledUpdate("0.6.12", waiting = "1 agent in api").waitingLine
        )
        assertEquals("Starting soon", ScheduledUpdate("0.6.12").waitingLine)
    }

    @Test
    fun theUpdateSaysWhatTheRestartDid() {
        assertEquals("", LandedUpdate.Outcome().summary)
        assertEquals(
            "3 agents kept running · 1 agent stopped mid-task · 1 terminal ended · " +
                "2 actions stopped",
            LandedUpdate.Outcome(kept = 3, stopped = 1, ended = 1, actions = 2).summary
        )
        assertEquals(
            "1 agent kept running · 2 terminals ended",
            LandedUpdate.Outcome(kept = 1, ended = 2).summary
        )
    }
}
