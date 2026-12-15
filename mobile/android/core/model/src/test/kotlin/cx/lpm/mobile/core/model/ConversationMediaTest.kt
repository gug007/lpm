package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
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
}
