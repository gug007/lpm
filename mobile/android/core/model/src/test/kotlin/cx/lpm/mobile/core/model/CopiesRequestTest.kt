package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CopiesRequestTest {
    private fun asked(vararg labels: String, runsHere: Boolean = false) = CopiesRequest(
        Project.parse(JsonObject(emptyMap())),
        DuplicateOptions(
            count = labels.size,
            labels = labels.toList(),
            abouts = labels.map { "About $it" },
            prompts = labels.map { "Task $it" },
            prompt = "Fix it"
        ),
        runsHere
    )

    @Test
    fun `none made opens the sheet again as it was`() {
        val request = asked("a", "b")
        assertEquals(CopiesLeft.Edit(request), CopiesLeft.of(request, left = 2))
    }

    @Test
    fun `some made asks for the others as they were typed`() {
        val rest = CopiesLeft.of(asked("a", "b", "c"), left = 2) as CopiesLeft.Rest
        val options = rest.request.options
        assertEquals(2, options.count)
        assertEquals(listOf("b", "c"), options.labels)
        assertEquals(listOf("About b", "About c"), options.abouts)
        assertEquals(listOf("Task b", "Task c"), options.prompts)
        assertEquals("Fix it", options.prompt)
    }

    @Test
    fun `the prompt that ran in its own tab isn't asked for again`() {
        val request = asked("a", "b", runsHere = true)
        assertEquals(CopiesLeft.Rest(request), CopiesLeft.of(request, left = 2))
    }

    @Test
    fun `nothing is offered without a count of what is left`() {
        val request = asked("a", "b")
        listOf(null, 0, 3).forEach { assertNull(CopiesLeft.of(request, it)) }
        assertNull(CopiesLeft.of(null, left = 2))
    }
}
