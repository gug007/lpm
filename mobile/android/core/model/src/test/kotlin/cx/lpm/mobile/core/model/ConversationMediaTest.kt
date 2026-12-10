package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class ConversationMediaTest {
    private val video = ConversationMedia("/m/x.mp4", ConversationMedia.Kind.Video, made = true)
    private val shot = ConversationMedia("/p/a.png", ConversationMedia.Kind.Image)
    private val card = ConversationMedia("/p/card.png", ConversationMedia.Kind.Image, made = true)

    @Test
    fun placesWhatLpmMadeLargeAndTheRestSmallEachFileOnce() {
        val placed = ConversationMedia.placed(listOf(shot, video, shot.copy(width = 6), card))
        assertEquals(listOf(video, card), placed.made)
        assertEquals(listOf(shot), placed.named)
    }

    @Test
    fun anAnswerInPiecesIsPlacedAsOne() {
        val items = listOf(
            ConversationItem("a", ConversationItem.Kind.Text("one"), media = listOf(shot)),
            ConversationItem("b", ConversationItem.Kind.Text("two"), media = listOf(video, shot))
        )
        assertEquals(
            ConversationMedia.Placed(listOf(video), listOf(shot)),
            ConversationMedia.placed(items)
        )
    }
}
