package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ConversationMediaTest {
    private val video = ConversationMedia("/m/x.mp4", ConversationMedia.Kind.Video, made = true)
    private val shot = ConversationMedia("/p/a.png", ConversationMedia.Kind.Image)
    private val card = ConversationMedia("/p/card.png", ConversationMedia.Kind.Image, made = true)

    private fun text(id: String, vararg media: ConversationMedia) =
        ConversationItem(id, ConversationItem.Kind.Text(id), media = media.toList())

    @Test
    fun placesWhatLpmMadeLargeAndTheRestSmallEachFileOnce() {
        val placed = ConversationMedia.placed(
            listOf(text("a", shot, video, shot.copy(width = 6), card))
        )
        assertEquals(listOf(video, card), placed.made)
        assertEquals(listOf(shot), placed.named)
    }

    @Test
    fun anAnswerInPiecesIsPlacedAsOne() {
        assertEquals(
            ConversationMedia.Placed(listOf(video), listOf(shot)),
            ConversationMedia.placed(listOf(text("a", shot), text("b", video, shot)))
        )
    }

    @Test
    fun aFileNamedTwiceShowsAsItWasLastWritten() {
        val again = shot.copy(version = 2, height = 20)
        val other = ConversationMedia("/p/b.png", ConversationMedia.Kind.Image, version = 9)
        val items = listOf(text("a", shot.copy(version = 1), other), text("b", again))
        assertEquals(listOf(again, other), ConversationMedia.placed(items).named)
    }

    @Test
    fun aFileWrittenAgainIsAnotherPicture() {
        fun read(extra: String) = ConversationMedia.parse(
            Json.parseToJsonElement(
                """{"path":"/m/v.mp4","kind":"video","poster":"/m/v.jpg"$extra}"""
            ).jsonObject
        )!!
        val written = read(""","version":1798430000123""")
        assertEquals(MediaFile("/m/v.mp4", 1_798_430_000_123), written.file)
        assertEquals(MediaFile("/m/v.jpg", 1_798_430_000_123), written.posterFile)
        assertNull("a Mac that doesn't say", read("").file.version)
    }

    @Test
    fun aSoundComesWithItsLengthAndSaysWhenItsGone() {
        fun read(extra: String) = ConversationMedia.parse(
            Json.parseToJsonElement(
                """{"path":"/m/welcome.mp3","kind":"audio","made":true$extra}"""
            ).jsonObject
        )!!
        val there = read(""","duration":4.5""")
        assertEquals(ConversationMedia.Kind.Audio, there.kind)
        assertEquals(4.5, there.duration!!, 0.0)
        assertEquals(false, there.gone)
        val gone = read(""","gone":true""")
        assertEquals(true, gone.gone)
        assertEquals("welcome.mp3", gone.name)
        assertEquals(listOf(gone), ConversationMedia.placed(listOf(text("a", gone))).made)
    }

    @Test
    fun isNamedByItsPathsLastPartOnWindowsToo() {
        fun name(path: String) = ConversationMedia(path, ConversationMedia.Kind.Image).name
        assertEquals("shot.png", name("/Users/me/shot.png"))
        assertEquals("shot.png", name("""C:\Users\me\shot.png"""))
        assertEquals("shot.png", name("""C:\Users/me/shot.png"""))
        assertEquals("shot.png", name("""\\server\share\shot.png"""))
        assertEquals("a\\b.png", name("/Users/me/a\\b.png"))
    }
}
