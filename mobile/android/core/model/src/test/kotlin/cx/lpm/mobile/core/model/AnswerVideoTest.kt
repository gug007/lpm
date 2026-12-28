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
    fun `says how far it is and when it's ready`() {
        fun at(step: Int, now: String) = AnswerVideo.parse(
            json("""{"id":"v","item":"a","stage":"making","step":$step,"now":$now}""")
        )!!
        val rendering =
            at(3, """{"label":"Rendering the video","percent":62,"endsAt":1118000}""")
        assertEquals("Rendering the video", rendering.doingLabel)
        assertEquals("62%", rendering.percentLabel)
        assertEquals("2 min left", rendering.clock(1_000_000, 1_000_000))
        assertEquals("under 1 min left", rendering.clock(1_000_000, 1_080_000))
        assertEquals("almost done", rendering.clock(1_000_000, 1_200_000))
        assertEquals(0.905f, rendering.progress, 0.001f)

        val voice = at(1, """{"label":"Recording the voice","percent":40}""")
        assertEquals("40%", voice.percentLabel)
        assertEquals(0.4f, voice.stepShare)
        val checking = at(3, """{"label":"Checking the video","percent":100}""")
        assertEquals("Checking the video", checking.doingLabel)
        assertNull("done, so there's no number to say", checking.percentLabel)
        val untold = video("making")!!
        assertEquals("a Mac that can't tell", "Recording the voice", untold.doingLabel)
        assertEquals("3 min so far", untold.clock(untold.startedAt, 190_001))
    }

    @Test
    fun `a finished one says a newer one didn't finish`() {
        val back = video("ready", """$media,"unfinished":{"id":"v2","why":"Out of usage"}""")
        assertEquals(AnswerVideo.Unfinished("v2", "Out of usage"), back?.unfinished)
        assertNull(video("ready", media)?.unfinished)
    }

    @Test
    fun `shows a picture of one on its way, and a stopped one's last`() {
        assertNull("nothing to see yet, or an older Mac", video("making")?.still)
        val still = """"still":"/m/frames/02.jpg""""
        assertEquals("/m/frames/02.jpg", video("making", still)?.still)
        assertEquals("/m/frames/02.jpg", video("failed", still)?.still)
    }

    @Test
    fun `reads a finished one's title and chapters`() {
        val ready = video("ready", """"title":"A coupon",$media""")!!
        assertEquals("A coupon", ready.name)
        assertEquals(listOf("One", "Two"), ready.chapters.map { it.text })
        assertNull("there's no file to watch", video("ready"))
        assertNull(video("drawn by a newer Mac"))
    }

    @Test
    fun `says which qualities are better`() {
        val low = video("ready", """"quality":"low",$media""")!!
        assertEquals(listOf(VideoQuality.NORMAL, VideoQuality.HIGH), low.quality?.better)
        assertEquals(emptyList<VideoQuality>(), VideoQuality.HIGH.better)
        assertNull("an older Mac can't be asked for one", video("making")?.quality)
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
