package cx.lpm.mobile.core.designsystem.component

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import org.junit.Assert.assertEquals
import org.junit.Test

class MarkdownInlineTest {
    private val code = SpanStyle(color = Color.Blue)
    private val link = SpanStyle(color = Color.Red)

    private fun parse(text: String) = markdownInline(text, code, link)

    @Test
    fun markersBecomeStylesAndLeaveTheText() {
        val s = parse("A **bold**, *em* and ~~gone~~ `x * y` word")
        assertEquals("A bold, em and gone x * y word", s.text)
        val styles = s.spanStyles.associate { s.text.substring(it.start, it.end) to it.item }
        assertEquals(FontWeight.Bold, styles.getValue("bold").fontWeight)
        assertEquals(FontStyle.Italic, styles.getValue("em").fontStyle)
        assertEquals(TextDecoration.LineThrough, styles.getValue("gone").textDecoration)
        assertEquals(code, styles.getValue("x * y"))
    }

    @Test
    fun linksAreTappableAndNestStyles() {
        val s = parse("See [the **docs**](https://lpm.cx/docs).")
        assertEquals("See the docs.", s.text)
        val url = s.getLinkAnnotations(0, s.length).single()
        assertEquals("https://lpm.cx/docs", (url.item as LinkAnnotation.Url).url)
        assertEquals("the docs", s.text.substring(url.start, url.end))
    }

    private fun links(text: String) = parse(text).let { s ->
        s.getLinkAnnotations(0, s.length).map {
            s.text.substring(it.start, it.end) to (it.item as LinkAnnotation.Url).url
        }
    }

    @Test
    fun addressesWrittenOutAreLinks() {
        val said = "Open http://localhost:5199/x?y=1. It's on https://a.co/b_c_d (see " +
            "https://a.co/p), **https://a.co/w_(x)**, www.lpm.cx and me@lpm.cx."
        assertEquals(
            listOf(
                "http://localhost:5199/x?y=1" to "http://localhost:5199/x?y=1",
                "https://a.co/b_c_d" to "https://a.co/b_c_d",
                "https://a.co/p" to "https://a.co/p",
                "https://a.co/w_(x)" to "https://a.co/w_(x)",
                "www.lpm.cx" to "http://www.lpm.cx",
                "me@lpm.cx" to "mailto:me@lpm.cx"
            ),
            links(said)
        )
        assertEquals(said.replace("**", ""), parse(said).text)
        assertEquals("See https://a.co now", parse("See <https://a.co> now").text)
        assertEquals(listOf("https://a.co" to "https://a.co"), links("See <https://a.co> now"))
    }

    @Test
    fun addressesInCodeAndInLinksStayAsTheyAre() {
        assertEquals(emptyList<Any>(), links("Run `curl https://a.co` or https:// alone"))
        assertEquals(
            listOf("https://a.co" to "https://b.co"),
            links("[https://a.co](https://b.co)")
        )
        assertEquals(emptyList<Any>(), links("x < y and a <b>bold</b> @name"))
    }

    @Test
    fun linksHoldBracketsOfTheirOwn() {
        val said = "I changed [page.tsx](/app/(marketing)/page.tsx:12) and see " +
            "[Mercury](https://en.wikipedia.org/wiki/Mercury_(planet)) for the name."
        assertEquals("I changed page.tsx and see Mercury for the name.", parse(said).text)
        assertEquals(
            listOf(
                "page.tsx" to "/app/(marketing)/page.tsx:12",
                "Mercury" to "https://en.wikipedia.org/wiki/Mercury_(planet)"
            ),
            links(said)
        )
        assertEquals(
            listOf("app/[id]/page.tsx" to "app/[id]/page.tsx"),
            links("[app/[id]/page.tsx](app/[id]/page.tsx)")
        )
        assertEquals(
            listOf("docs" to "https://a.co/x", "a" to "https://a.co/(b"),
            links("list[ of [docs](https://a.co/x \"The docs\") and [a](https://a.co/\\(b)")
        )
        assertEquals("[a](https://a.co/(b", parse("[a](https://a.co/(b").text)
    }

    @Test
    fun unclosedMarkersAndEscapesStayLiteral() {
        assertEquals("2 * 3 = 6", parse("2 * 3 = 6").text)
        assertEquals("snake_case_name", parse("snake_case_name").text)
        assertEquals("*not em*", parse("\\*not em\\*").text)
        assertEquals("[just brackets]", parse("[just brackets]").text)
        assertEquals("`open", parse("`open").text)
    }

    @Test
    fun namedCodeAndStrongSpansLinkWhereTheyGo() {
        val s = markdownInline("Edited `a.ts`, **b.ts** and `c.ts`; *d.ts*", code, link) { name ->
            if (name == "c.ts") null else LinkAnnotation.Clickable(name) {}
        }
        assertEquals("Edited a.ts, b.ts and c.ts; d.ts", s.text)
        assertEquals(
            listOf("a.ts", "b.ts"),
            s.getLinkAnnotations(0, s.length).map { s.text.substring(it.start, it.end) }
        )
    }

    @Test
    fun plainTextDropsTheMarkdown() {
        assertEquals(
            "Title\nSome bold and code.\n• one\n  • two\nlet x = 1\n",
            markdownPlainText(
                "# Title\n\nSome **bold** and `code`.\n\n- one\n  - two\n\n" +
                    "```\nlet x = 1\n```\n---"
            )
        )
    }
}
