package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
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

    @Test
    fun `a form shows the answers, and the questions still open`() {
        val deploy = action(
            """{"name":"deploy","cmd":"deploy --env {{env}} --note \"{{note}}\" {{token}}\n",
                "inputs":[{"key":"env","label":"Environment"},{"key":"note","label":"Note"},
                {"key":"token","label":"Token","type":"password"}]}"""
        )
        fun command(text: String) = ActionCommand.Part(text, ActionCommand.From.Command)
        fun answer(text: String) = ActionCommand.Part(text, ActionCommand.From.Answer)
        assertEquals(
            listOf(
                command("deploy --env "),
                answer("staging"),
                command(" --note \""),
                ActionCommand.Part("Note", ActionCommand.From.Question),
                command("\" "),
                answer("••••••")
            ),
            ActionCommand.parts(deploy, mapOf("env" to "staging", "token" to "s3cret"))
        )
        val noted = ActionCommand.parts(deploy, mapOf("note" to "a b"))
        assertEquals(answer("\"'a b'\""), noted[3])
        assertTrue(ActionCommand.parts(action("""{"name":"page"}"""), emptyMap()).isEmpty())
    }
}
