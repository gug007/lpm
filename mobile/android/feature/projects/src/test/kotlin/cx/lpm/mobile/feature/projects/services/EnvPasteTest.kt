package cx.lpm.mobile.feature.projects.services

import org.junit.Assert.assertEquals
import org.junit.Test

/** The parsing cases are the desktop's (`envPaste.test.ts`). */
class EnvPasteTest {
    private fun List<EnvRow>.pairs() = map { "${it.key}=${it.value}" }

    @Test
    fun `reads lines without comments, blanks and quotes`() {
        val text = listOf(
            "# Payments",
            "STRIPE_KEY=sk_test_123",
            "",
            "NAME=\"Acme Shop\"",
            "GREETING='hi there'",
            "export PORT = 3000",
            "EMPTY=",
            "UNSET= # fill this in",
            "NOTE=hello # said on start",
            "COLOR=#ff8800",
            "URL=https://acme.test/?a=1&b=2#top"
        ).joinToString("\r\n")
        assertEquals(
            listOf(
                "STRIPE_KEY=sk_test_123",
                "NAME=Acme Shop",
                "GREETING=hi there",
                "PORT=3000",
                "EMPTY=",
                "UNSET=",
                "NOTE=hello",
                "COLOR=#ff8800",
                "URL=https://acme.test/?a=1&b=2#top"
            ),
            parseEnvLines(text).pairs()
        )
    }

    @Test
    fun `keeps a quoted value over several lines whole`() {
        assertEquals(
            listOf("KEY=-----BEGIN-----\nabc==\n-----END-----", "NEXT=1"),
            parseEnvLines("KEY=\"-----BEGIN-----\nabc==\n-----END-----\"\nNEXT=1").pairs()
        )
        assertEquals(
            listOf("KEY=a\nb \"c\" \\d"),
            parseEnvLines("""KEY="a\nb \"c\" \d"""").pairs()
        )
    }

    @Test
    fun `takes the last value of a name, and finds none in other text`() {
        assertEquals(listOf("A=3", "B=2"), parseEnvLines("A=1\nB=2\nA=3").pairs())
        listOf("API_KEY", "", "https://acme.test/?a=1", "two words", "# A=1").forEach {
            assertEquals(it, emptyList<EnvRow>(), parseEnvLines(it))
        }
    }

    @Test
    fun `pasted lines fill the blank row and update names already there`() {
        val rows = listOf(EnvRow("A", "1"), EnvRow(), EnvRow("C", "3"))
        val after = rows.withEditedKey(rows[1].id, "X=x\nC=9\nY=y")
        assertEquals(listOf("A=1", "X=x", "Y=y", "C=9"), after.pairs())
        assertEquals(rows[0].id, after[0].id)
    }

    @Test
    fun `pasted into a filled row they land under it, and over its name in its place`() {
        val rows = listOf(EnvRow("A", "1"), EnvRow("C", "3"))
        assertEquals(
            listOf("A=1", "X=x", "Y=y", "C=3"),
            rows.withEditedKey(rows[0].id, "AX=x\nY=y").pairs()
        )
        val named = listOf(EnvRow("AB", "old"))
        assertEquals(listOf("A=1"), named.withEditedKey(named[0].id, "A=1").pairs())
    }

    @Test
    fun `typing only changes the name, and a Return adds no line`() {
        val rows = listOf(EnvRow("API", "1"))
        assertEquals(listOf("API_=1"), rows.withEditedKey(rows[0].id, "API_").pairs())
        assertEquals(listOf("API_KEY=1"), rows.withEditedKey(rows[0].id, "API_KEY").pairs())
        assertEquals(rows, rows.withEditedKey(rows[0].id, "API\n"))
    }
}
