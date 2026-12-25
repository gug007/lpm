package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RepoConfigErrorTest {
    private fun read(fields: String) =
        Project.parse(Json.parseToJsonElement("""{"name":"shop"$fields}""").jsonObject)
            .repoConfigError

    @Test
    fun `a broken shared file comes with its problem and what is left of it`() {
        assertEquals(
            RepoConfigError("bad (line 6)", actions = true),
            read(""","repoConfigError":{"error":"bad (line 6)","actions":true}""")
        )
        assertEquals(
            RepoConfigError("bad", actions = false),
            read(""","repoConfigError":{"error":"bad"}""")
        )
    }

    @Test
    fun `a file that loads and an older Mac say nothing`() {
        assertNull(read(""))
        assertNull(read(""","repoConfigError":null"""))
    }
}
