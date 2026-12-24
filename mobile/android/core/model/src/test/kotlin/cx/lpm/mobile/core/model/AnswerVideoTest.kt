package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The desktop's conversation/answerVideo.test.ts. */
class AnswerVideoTest {
    private val media = """"media":{"path":"/m/v.mp4","kind":"video","made":true,"duration":68.6,
        "chapters":[{"at":0,"title":"One"},{"at":22,"title":"Two"}]}"""

    private fun video(stage: String, extra: String = ""): AnswerVideo? = AnswerVideo.parse(
        json(
            """{"id":"v","item":"a","depth":"steps","stage":"$stage","step":1,"startedAt":1
                ${if (extra.isEmpty()) "" else ",$extra"}}"""
        )
    )

    private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    @Test
    fun `says the step it's on`() {
        val making = video("making")!!
        assertEquals(AnswerVideoDepth.STEPS, making.depth)
        assertEquals("Recording the voice", making.stepLabel)
        assertEquals(0.375f, making.progress)
        val ahead = AnswerVideo.parse(json("""{"id":"v","item":"a","stage":"making","step":9}"""))
        assertEquals("Putting it together", ahead?.stepLabel)
    }

    @Test
    fun `reads a finished one's length and chapters`() {
        val ready = video("ready", """"title":"A coupon",$media""")!!
        assertEquals("A coupon", ready.name)
        assertEquals("1:08 · 2 chapters", ready.lengthLabel)
        assertEquals(listOf("One", "Two"), ready.chapters.map { it.text })
        assertNull("there's no file to watch", video("ready"))
        assertNull(video("drawn by a newer Mac"))
    }

    @Test
    fun `says why one stopped, else where it got to`() {
        assertEquals("Out of usage", video("failed", """"error":"Out of usage"""")?.failedLabel)
        assertEquals("It stopped while recording the voice", video("failed")?.failedLabel)
    }

    @Test
    fun `asks about a moment with the words said there`() {
        val lines = """"lines":[{"at":1,"text":"First."},{"at":9.5,"text":"Second."}]"""
        val ready = video("ready", "$media,$lines")!!
        assertEquals("At 0:12 in the video (“Second.”): ", ready.ask(12.9))
        assertEquals("At 0:00 in the video: ", ready.ask(0.0))
    }

    @Test
    fun `a frame without videos says nothing about them`() {
        assertNull(AnswerVideo.list(json("{}")))
        assertEquals(emptyList<AnswerVideo>(), AnswerVideo.list(json("""{"videos":[]}""")))
    }
}
