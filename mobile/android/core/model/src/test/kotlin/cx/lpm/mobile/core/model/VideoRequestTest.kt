package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same cases as the desktop's `videoRequest.test.ts`, so every screen sends the same call. */
class VideoRequestTest {
    @Test
    fun `calls the skill with the prompt as written`() {
        assertEquals(
            "/explaincast How does checkout apply a coupon?",
            VideoRequest.build("claude", "How does checkout apply a coupon?")
        )
    }

    @Test
    fun `uses the skill mention for every agent but Claude Code`() {
        assertEquals(
            "\$explaincast Show the signup flow",
            VideoRequest.build("codex", "Show the signup flow")
        )
        assertTrue(VideoRequest.build("", "Show the signup flow").startsWith("\$explaincast "))
    }

    @Test
    fun `keeps a prompt of several lines whole`() {
        assertEquals(
            "/explaincast Show checkout.\nThen the refund.",
            VideoRequest.build("claude", "  Show checkout.\nThen the refund.  ")
        )
    }

    @Test
    fun `leaves a prompt that already calls the skill alone`() {
        assertEquals(
            "/explaincast Explain retries",
            VideoRequest.build("claude", "/explaincast Explain retries")
        )
        assertEquals(
            "\$explaincast Explain retries",
            VideoRequest.build("codex", "\$explaincast Explain retries")
        )
        assertEquals(
            "/explaincast /explaincasting is fun",
            VideoRequest.build("claude", "/explaincasting is fun")
        )
    }

    @Test
    fun `asks for a quality at the end, unless it's the normal one or the prompt names its own`() {
        assertEquals(
            "/explaincast Show checkout --quality low",
            VideoRequest.build("claude", "Show checkout", VideoQuality.LOW)
        )
        assertEquals(
            "/explaincast Show checkout",
            VideoRequest.build("claude", "Show checkout", VideoQuality.NORMAL)
        )
        assertEquals(
            "/explaincast Show checkout --quality high",
            VideoRequest.build("claude", "Show checkout --quality high", VideoQuality.LOW)
        )
    }

    @Test
    fun `reads a request back into what it's about`() {
        assertEquals(
            VideoRequest.Read("Show checkout.\nThen the refund.", VideoQuality.HIGH),
            VideoRequest.read(
                VideoRequest.build("claude", "Show checkout.\nThen the refund.", VideoQuality.HIGH)
            )
        )
        assertEquals(
            VideoRequest.Read("Show checkout", null),
            VideoRequest.read("\$explaincast Show checkout")
        )
        assertEquals(
            VideoRequest.Read("Show it", VideoQuality.LOW),
            VideoRequest.read("/explaincast --quality low Show it")
        )
        assertEquals(
            VideoRequest.Read("Show it --quality best", null),
            VideoRequest.read("/explaincast Show it --quality best")
        )
        assertNull(VideoRequest.read("/explaincasting is fun"))
        assertNull(VideoRequest.read("What does /explaincast do?"))
    }
}
