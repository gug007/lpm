package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StartProfileTest {
    private fun project(
        running: Boolean = false,
        active: String = "",
        last: String = "",
        profiles: List<String> = listOf("api", "web")
    ): Project {
        val listed = profiles.joinToString { """{"name":"$it","services":["$it"]}""" }
        val json = """{"name":"shop","running":$running,"activeProfile":"$active",""" +
            """"lastProfile":"$last","profiles":[$listed]}"""
        return Project.parse(Json.parseToJsonElement(json).jsonObject)
    }

    @Test
    fun startsTheProfileInUseElseTheLastOne() {
        assertEquals("api", project(running = true, active = "api", last = "web").startProfile)
        assertEquals("web", project(last = "web").startProfile)
        assertEquals("", project().startProfile)
    }

    @Test
    fun startRunsADeclaredProfileOrEveryService() {
        val both = listOf("default", "web")
        assertEquals("default", project(profiles = both).runProfile)
        assertEquals("web", project(last = "web", profiles = both).runProfile)
        assertNull(project().runProfile)
        assertNull(project(last = "gone", profiles = both).runProfile)
    }

    @Test
    fun startIsNamedAfterADeclaredProfileWhileStopped() {
        assertEquals("web", project(last = "web").startLabelProfile)
        assertNull(project(last = "default").startLabelProfile)
        assertNull(project(running = true, active = "web", last = "web").startLabelProfile)
        assertNull(project().startLabelProfile)
    }

    @Test
    fun everyServiceIsAChoiceWithoutADefaultProfile() {
        assertTrue(project().offersEveryService)
        assertFalse(project(profiles = listOf("default", "web")).offersEveryService)
        assertFalse(project(profiles = emptyList()).offersEveryService)
    }
}
