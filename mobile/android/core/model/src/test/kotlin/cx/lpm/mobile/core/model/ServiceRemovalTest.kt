package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

class ServiceRemovalTest {
    private val project = Project.parse(
        Json.parseToJsonElement(
            """{"name":"shop","running":true,"services":[{"name":"web"}],"profiles":[
                {"name":"full","services":["web","api"]},
                {"name":"frontend","services":["web"]},
                {"name":"backend","services":["api"]}]}"""
        ) as JsonObject
    )

    @Test
    fun saysWhatStopsAndWhichProfilesChange() {
        assertEquals(
            ServiceRemoval("web", true, listOf("full"), listOf("frontend")),
            project.removalOf("web", macStops = true)
        )
        assertEquals(
            ServiceRemoval("api", false, listOf("full"), listOf("backend")),
            project.removalOf("api", macStops = true)
        )
    }

    @Test
    fun anOlderMacLeavesItRunning() =
        assertEquals(false, project.removalOf("web", macStops = false).running)
}
