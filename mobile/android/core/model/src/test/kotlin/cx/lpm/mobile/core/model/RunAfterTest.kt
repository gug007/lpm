package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RunAfterTest {
    private fun action(text: String): Action =
        Action.parse(Json.parseToJsonElement(text) as JsonObject)

    @Test
    fun `a button's short name drops the readings its label adds`() {
        assertEquals(
            "🚀 Release",
            action(
                """{"name":"release","emoji":"🚀","label":"Release · v2.4.1 · 3d ago"}"""
            ).shortName
        )
        assertEquals("deploy", action("""{"name":"deploy","label":" · v2"}""").shortName)
        assertEquals("Lint", action("""{"name":"lint","label":"Lint"}""").shortName)
    }

    @Test
    fun `only a plain command can wait to run`() {
        assertTrue(action("""{"name":"lint","cmd":"npm run lint"}""").canRunAfter)
        assertFalse(action("""{"name":"stars","cmd":""}""").canRunAfter)
        assertFalse(action("""{"name":"page","cmd":"x","type":"app"}""").canRunAfter)
        assertFalse(
            action("""{"name":"g","cmd":"x","children":[{"name":"g:a","cmd":"a"}]}""").canRunAfter
        )
    }

    @Test
    fun `the chosen answers read as their options say them, without a password`() {
        val release = action(
            """{"name":"release","cmd":"x","inputs":[
               {"key":"bump","type":"radio",
                "options":[{"label":"Patch — 1.0.1","value":"patch"}]},
               {"key":"channel"},{"key":"token","type":"password"},{"key":"notes"}]}"""
        )
        val values = mapOf(
            "bump" to "patch",
            "channel" to "Stable",
            "token" to "secret",
            "notes" to ""
        )
        assertEquals("Patch, Stable", release.choicesText(values))
    }

    @Test
    fun `an action option is worded with the button's name`() {
        val option = RunAfterOption(
            on = "actionFinished",
            target = "run-1",
            label = "release finishes",
            chip = "after release",
            now = "running",
            action = "release"
        )
        val named = option.named("🚀 Release")
        assertEquals("🚀 Release finishes", named.label)
        assertEquals("after 🚀 Release", named.chip)
        val wait = RunAfterWait.of(
            "lpm",
            action("""{"name":"deploy","label":"Deploy","cmd":"x"}"""),
            named,
            emptyMap()
        )
        assertTrue(wait.waitsOn(option))
        assertEquals("Deploy", wait.actionLabel)
    }
}
