package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

/** The command shown under "Run X?", filled in as the Mac fills in the one it runs. */
class ActionCommandTest {
    private fun action(json: String) = Action.parse(Json.parseToJsonElement(json).jsonObject)

    @Test
    fun `answers are quoted for where they sit`() {
        val dollar = "$"
        listOf(
            Triple("./deploy.sh --env {{x}}", "staging", "./deploy.sh --env staging"),
            Triple("git tag {{x}}", "v1 final", "git tag 'v1 final'"),
            Triple("echo {{x}}", "it's", "echo 'it'\\''s'"),
            Triple("run {{x}}", "", "run ''"),
            Triple("sh -c {{x|raw}}", "a | b", "sh -c a | b"),
            Triple("echo \"hi {{x}}\"", "Ana Smith", "echo \"hi \"'Ana Smith'\"\""),
            Triple("echo \"[{{x}}]\"", "", "echo \"[]\""),
            Triple("echo 'hi {{x}}!'", "it's me", "echo 'hi it'\\''s me!'"),
            Triple(
                "echo \"$dollar(printf %s {{x}})\" {{x}}",
                "a b",
                "echo \"$dollar(printf %s 'a b')\" 'a b'"
            ),
            Triple("echo `echo {{x}}`", "a`b", "echo `echo 'a\\`b'`"),
            Triple("echo \\\"{{x}}", "a b", "echo \\\"'a b'"),
            Triple("echo {{other}} {{x}}", "y", "echo {{other}} y")
        ).forEach { (cmd, value, expected) ->
            assertEquals(expected, ActionCommand.filled(cmd, mapOf("x" to value)))
        }
    }

    @Test
    fun `secret answers show as dots`() {
        val deploy = action(
            """{"name":"deploy","cmd":"deploy --env {{env}} --token {{token}}\n",
                "inputs":[{"key":"env"},{"key":"token","type":"password"}]}"""
        )
        assertEquals(
            "deploy --env production --token ••••••",
            ActionCommand.shown(deploy, mapOf("env" to "production", "token" to "s3cret value"))
        )
        assertEquals("", ActionCommand.shown(action("""{"name":"page"}"""), emptyMap()))
    }
}
