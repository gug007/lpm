package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class MentionPathTest {
    @Test
    fun `a path without spaces goes in as it is`() {
        assertEquals("app/page.tsx", mentionPath("app/page.tsx", "claude"))
        assertEquals("app/(shop)/page.tsx", mentionPath("app/(shop)/page.tsx", "gemini"))
    }

    @Test
    fun `a path with a space goes in quotes`() {
        assertEquals("\"docs/Brand guide.md\"", mentionPath("docs/Brand guide.md", "claude"))
        assertEquals("\"docs/Brand guide.md\"", mentionPath("docs/Brand guide.md", ""))
        assertEquals("a \"b\".md", mentionPath("a \"b\".md", "claude"))
    }

    @Test
    fun `gemini gets each special character escaped, but not on Windows`() {
        assertEquals(
            "docs/Brand\\ guide\\ \\(v2\\).md",
            mentionPath("docs/Brand guide (v2).md", "gemini")
        )
        assertEquals(
            "\"docs/Brand guide.md\"",
            mentionPath("docs/Brand guide.md", "gemini", windows = true)
        )
    }
}
