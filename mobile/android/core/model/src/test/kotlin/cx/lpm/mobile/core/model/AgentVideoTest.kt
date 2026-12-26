package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.AnswerVideo.Stage
import cx.lpm.mobile.core.model.ConversationItem.Kind
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

private const val FILE = "/v/tour/tour.mp4"
private const val MINUTE = 60_000L

/** The desktop's conversation/agentVideos.test.ts, and iOS's AgentVideoTests. */
class AgentVideoTest {
    private val zone = ZoneId.of("UTC")
    private val day = LocalDate.of(2026, 12, 26)
    private val start = day.atTime(9, 0).atZone(zone).toInstant().toEpochMilli()

    private fun at(minute: Long) = start + minute * MINUTE

    private fun prompt(id: String, minute: Long) =
        ConversationItem(id, Kind.Prompt(id, 0), at(minute))

    private fun reply(id: String, minute: Long, file: String? = null) = ConversationItem(
        id,
        Kind.Text(id),
        at(minute),
        media = listOfNotNull(file?.let { ConversationMedia(it, ConversationMedia.Kind.Video) })
    )

    private fun video(minute: Long, stage: Stage = Stage.Making) = AgentVideo(
        id = "/v/tour",
        title = "Tour",
        stage = stage,
        step = 2,
        runAt = at(minute),
        media = ConversationMedia(FILE, ConversationMedia.Kind.Video)
            .takeIf { stage == Stage.Ready }
    )

    private fun placed(items: List<ConversationItem>, video: AgentVideo): List<String> =
        ConversationRow.rows(items, zone = zone, today = day)
            .with(listOf(AgentVideoPlace.Key(video)), items)
            .map { it.id }
            .filterNot { it.startsWith("day:") }

    private val asked = listOf(prompt("p1", 0), reply("a1", 13))

    @Test
    fun `stays under all its prompt led to`() {
        assertEquals(listOf("p1", "a1", "videos:p1"), placed(asked, video(5)))
        // Asked for before anything the chat holds.
        assertEquals(listOf("p1", "a1"), placed(asked, video(-5)))
        val later = asked + prompt("p2", 90) + reply("a2", 91)
        assertEquals(
            listOf("p1", "a1", "videos:p1", "gap:p2", "p2", "a2"),
            placed(later, video(5))
        )
        // Its newest run is for the newer prompt.
        assertEquals("videos:p2", placed(later, video(92)).last())
    }

    @Test
    fun `gives its place to the reply with the file`() {
        assertEquals("videos:p1", placed(asked, video(12, Stage.Ready)).last())
        val told = listOf(prompt("p1", 0), reply("a1", 13, FILE))
        assertEquals(listOf("p1", "a1"), placed(told, video(12, Stage.Ready)))
        assertEquals("videos:p1", placed(told, video(16)).last())
    }

    @Test
    fun `lets go of one that came to nothing once the person went on`() {
        val failed = video(5, Stage.Failed)
        assertEquals("videos:p1", placed(asked, failed).last())
        assertFalse("videos:p1" in placed(asked + prompt("p2", 20), failed))
    }

    @Test
    fun `says how long and which it is`() {
        val made = video(5)
        assertEquals("just started", made.clock(at(0), at(0) + 30_000))
        assertEquals("3 min so far", made.clock(at(0), at(3) + 10_000))
        val rendering = made.copy(
            now = AnswerVideo.Now("Rendering the video", 62.0, at(10)),
            quality = VideoQuality.HIGH
        )
        assertEquals("5 min left", rendering.clock(at(0), at(5)))
        assertEquals("under 1 min left", rendering.clock(at(0), at(9) + 30_000))
        assertEquals("almost done", rendering.clock(at(0), at(11)))
        assertEquals("62%", rendering.percentLabel)
        assertEquals("High quality · Tour", rendering.caption(several = true))
        assertEquals("Tour", rendering.caption(several = false))
        assertEquals("Stop making the video.", rendering.stopAsk(several = false))
        assertEquals(
            "Stop making the video “Tour” (high quality).",
            rendering.stopAsk(several = true)
        )
    }

    @Test
    fun `reads what the Mac sends`() {
        fun parse(json: String) = AgentVideo.parse(Json.parseToJsonElement(json).jsonObject)
        val video = parse(
            """{"id":"/v/tour","title":"Tour","stage":"making","step":3,"startedAt":1,
                "runAt":1798000000123,"now":{"label":"Rendering the video","percent":62},
                "quality":"high","still":"/v/tour/frames/01.jpg"}"""
        )
        assertEquals(1_798_000_000_123, video?.runAt)
        assertEquals("Rendering the video", video?.doingLabel)
        assertEquals(VideoQuality.HIGH, video?.quality)
        assertEquals("/v/tour/frames/01.jpg", video?.still)
        // There's no file to watch.
        assertNull(parse("""{"id":"v","title":"T","stage":"ready","step":3,"runAt":1}"""))
    }
}
