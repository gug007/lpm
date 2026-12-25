package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

/** The desktop's sharedNames.test.ts. */
class ConversationSharedNamesTest {
    private fun tool(id: String, what: String, path: String) = ConversationItem.parse(
        Json.parseToJsonElement(
            """{"id":"$id","kind":"tool","what":"$what","verb":"Edited","state":"done","path":"$path"}"""
        ).jsonObject
    )!!

    private fun shared(vararg items: ConversationItem) =
        markSharedNames(items.toList()).filter { it.tool?.sharesName == true }.map { it.id }

    @Test
    fun `edits of files that share a name are marked`() {
        assertEquals(
            listOf("a", "c"),
            shared(
                tool("a", "edit", "/w/blog/page.tsx"),
                tool("b", "edit", "/w/layout.tsx"),
                tool("c", "edit", "/w/shop/page.tsx")
            )
        )
    }

    @Test
    fun `one file edited twice and a read aren't`() {
        assertEquals(
            emptyList<String>(),
            shared(
                tool("a", "edit", "/w/blog/page.tsx"),
                tool("b", "edit", "/w/blog/page.tsx"),
                tool("c", "read", "/w/shop/page.tsx")
            )
        )
    }
}
