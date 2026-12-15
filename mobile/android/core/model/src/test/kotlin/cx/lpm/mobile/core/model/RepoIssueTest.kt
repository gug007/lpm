package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RepoIssueTest {
    private fun obj(json: String): JsonObject = Json.parseToJsonElement(json).jsonObject

    private fun issue(number: Int, title: String, vararg labels: String) =
        RepoIssue(number, title, labels.toList())

    private val issues = listOf(
        issue(45, "Cart badge keeps the old count", "bug"),
        issue(38, "Split checkout into two steps"),
        issue(5, "Show delivery dates")
    )

    @Test
    fun `an issue is found by number, with or without the hash, or by its title`() {
        fun found(fragment: String) = issues.matching(fragment).map { it.number }
        assertEquals(listOf(45, 38, 5), found(""))
        assertEquals(listOf(45, 5), found("5"))
        assertEquals(listOf(5), found("#5"))
        assertEquals(listOf(38), found("CHECKOUT"))
        assertEquals("a label isn't searched, as on the desktop", emptyList<Int>(), found("bug"))
    }

    @Test
    fun `a bare at sign shows only the newest few`() {
        val many = (30 downTo 1).map { issue(it, "Issue") }
        assertEquals(listOf(30, 29, 28, 27, 26), many.matching("").map { it.number })
        assertEquals(20, many.matching("issue").size)
    }

    @Test
    fun `an entry without a number isn't an issue`() {
        assertNull(RepoIssue.parse(obj("""{"title":"No number"}""")))
        assertEquals(
            issue(45, "Cart badge", "bug"),
            RepoIssue.parse(obj("""{"number":45,"title":"Cart badge","labels":["bug"]}"""))
        )
    }

    @Test
    fun `an issue keeps who opened it and the branch a worktree started on it takes`() {
        val parsed = RepoIssue.parse(
            obj("""{"number":45,"title":"Cart","author":"priyan","branch":"45-cart"}""")
        )
        assertEquals("priyan", parsed?.author)
        assertEquals("45-cart", parsed?.branch)
    }

    @Test
    fun `the Issues list finds every word in the number, title, labels or who opened it`() {
        val listed = listOf(
            RepoIssue(45, "Cart badge keeps the old count", listOf("bug"), "priyan"),
            RepoIssue(38, "Split checkout", listOf("checkout"), "samlee")
        )
        fun found(query: String) = listed.filter { it.foundBy(query) }.map { it.number }
        assertEquals(listOf(45), found("bug priyan"))
        assertEquals(listOf(38), found("#38"))
        assertEquals(listOf(45, 38), found("  "))
        assertEquals(emptyList<Int>(), found("cart samlee"))
        assertEquals(listOf(38), found("CHECKOUT  split"))
    }
}
