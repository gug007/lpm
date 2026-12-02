package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AboutLinksTest {
    @Test
    fun namesALinkByTheWordsItIsWrittenWith() {
        val text = "Explore [GitHub](https://github.com) and " +
            "[the ticket](https://acme.atlassian.net/browse/AND-1)."
        assertEquals(
            listOf(
                "GitHub" to "https://github.com",
                "the ticket" to "https://acme.atlassian.net/browse/AND-1"
            ),
            AboutLinks.linksIn(text).map { it.name to it.url }
        )
        assertEquals(
            "#3",
            AboutLinks.linksIn("Bare https://github.com/acme/app/pull/3").single().name
        )
    }

    @Test
    fun namesTicketsThreadsAndPullRequests() {
        assertEquals(
            "AND-1423",
            AboutLinks.parse("https://acme.atlassian.net/browse/and-1423").name
        )
        assertEquals(
            "ENG-42 in Linear",
            AboutLinks.parse("https://linear.app/acme/issue/ENG-42/x").what
        )
        assertEquals("Slack thread", AboutLinks.parse("https://acme.slack.com/archives/C1/p2").name)
        assertEquals("#812", AboutLinks.parse("https://github.com/acme/app/pull/812/files").name)
        assertEquals("!9", AboutLinks.parse("https://gitlab.com/acme/app/-/merge_requests/9").name)
        assertEquals(AboutLink.Kind.Web, AboutLinks.parse("https://notslack.com/archives/x").kind)
    }

    @Test
    fun listsEachLinkOnceWithoutTrailingPunctuation() {
        val text = "Ticket: https://acme.atlassian.net/browse/AND-1423, thread " +
            "(https://acme.slack.com/archives/C1/p2). Again https://acme.atlassian.net/browse/AND-1423"
        assertEquals(listOf("AND-1423", "Slack thread"), AboutLinks.linksIn(text).map { it.name })
        assertEquals(emptyList<AboutLink>(), AboutLinks.linksIn("half typed https://"))
        val site = AboutLinks.parse("https://www.Example.com/docs/a).")
        assertEquals("https://www.Example.com/docs/a", site.url)
        assertEquals("example.com", site.name)
        assertEquals("D", AboutLinks.parse("https://docs.rs/serde").glyph)
    }

    @Test
    fun keysIconsByHostAndPort() {
        assertEquals(
            "acme.atlassian.net",
            AboutLinks.iconSite("https://Acme.Atlassian.net/browse/A-1")
        )
        assertEquals("localhost:3000", AboutLinks.iconSite("http://localhost:3000/x"))
        assertNull(AboutLinks.iconSite("mailto:a@b.c"))
    }

    @Test
    fun readsTheAboutFromAProject() {
        val p = Project.parse(
            Json.parseToJsonElement("""{"name":"a","about":" Fix it\n"}""").jsonObject
        )
        assertEquals("Fix it", p.about)
    }
}
