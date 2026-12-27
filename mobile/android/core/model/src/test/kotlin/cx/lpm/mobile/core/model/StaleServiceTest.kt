package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StaleServiceTest {
    private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    private val before = json("""{"cmd":"npm run dev","port":3000,"env":{"A":"1"}}""")

    private fun stale(
        change: String,
        savedAs: String = "web",
        services: String = """[{"name":"web","cmd":"npm run dev"}]"""
    ): StaleService? = Project.parse(
        json("""{"name":"shop","running":true,"services":$services,"allServices":$services}""")
    ).staleAfterSaving("web", savedAs, before, JsonObject(before + json(change)))

    @Test
    fun offersARestartWhenTheProcessWouldDiffer() {
        listOf(
            """{"cmd":"npm start"}""",
            """{"cwd":"apps/web"}""",
            """{"port":3001}""",
            """{"env":{"A":"2"}}"""
        ).forEach {
            assertEquals(it, StaleService("web"), stale(it))
        }
    }

    @Test
    fun aRenamedOneNeedsTheProjectStartedAgain() {
        val stale = stale("""{"cmd":"npm start"}""", savedAs = "site")
        assertEquals(StaleService("web", renamed = "site"), stale)
        assertEquals(false, stale?.canRestart)
    }

    @Test
    fun saysNothingWhenNothingItRunsWithChanged() {
        val cmd = """{"cmd":"npm start"}"""
        assertNull(stale("""{"portConflict":"free","dependsOn":["db"],"restart":"on-crash"}"""))
        assertNull(stale(cmd, services = """[{"name":"web","exited":true}]"""))
        assertNull(stale(cmd, services = "[]"))
        assertNull(
            stale(cmd, services = """[{"name":"web","cmd":"mac","configCmd":"npm run dev"}]""")
        )
    }
}
