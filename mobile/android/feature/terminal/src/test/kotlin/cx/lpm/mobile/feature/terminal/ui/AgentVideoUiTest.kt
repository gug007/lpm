package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentVideo
import cx.lpm.mobile.core.model.AgentVideoPlace
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.AnswerVideo.Stage
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.feature.terminal.conversation.AgentVideoReady
import cx.lpm.mobile.feature.terminal.conversation.AgentVideosView
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationPromptBubble
import cx.lpm.mobile.feature.terminal.conversation.ConversationVideos
import cx.lpm.mobile.feature.terminal.conversation.JumpToEndButton
import cx.lpm.mobile.feature.terminal.conversation.LocalVideos
import cx.lpm.mobile.feature.terminal.conversation.PinnedPrompt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** A video the chat's agent makes: its player, the request's own line, and the way to it. */
@RunWith(RobolectricTestRunner::class)
class AgentVideoUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val videos = ConversationVideos()
    private val actions = ConversationActions(
        onSend = { events.add(it) },
        onOpenPath = { events += "open $it" }
    )

    private fun video(id: String, stage: Stage, quality: VideoQuality? = null) = AgentVideo(
        id = id,
        title = "Tour",
        stage = stage,
        step = 3,
        runAt = System.currentTimeMillis(),
        quality = quality,
        media = ConversationMedia("/v/$id.mp4", ConversationMedia.Kind.Video)
            .takeIf { stage == Stage.Ready }
    )

    private fun show(vararg made: AgentVideo) {
        videos.agent = made.associateBy { it.id }
        compose.setContent {
            LpmTheme(darkTheme = true) {
                CompositionLocalProvider(LocalVideos provides videos) {
                    AgentVideosView(
                        AgentVideoPlace("p", made.map { it.id }, System.currentTimeMillis()),
                        actions
                    )
                }
            }
        }
    }

    @Test
    fun `goes from how far it is to a player`() {
        show(video("a", Stage.Making))
        compose.onNodeWithText("Putting it together").assertExists()
        compose.onNodeWithText("just started").assertExists()
        val now = AnswerVideo.Now("Rendering the video", 62.0, System.currentTimeMillis() + 118_000)
        videos.agent = mapOf("a" to video("a", Stage.Making).copy(now = now))
        compose.onNodeWithText("62%").assertExists()
        compose.onNodeWithText("2 min left").assertExists()
        compose.onNodeWithText("Stop").performClick()
        videos.agent = mapOf("a" to video("a", Stage.Failed))
        compose.onNodeWithText("The video didn’t finish").assertExists()
        compose.onNodeWithText("Try Again").performClick()
        videos.agent = mapOf("a" to video("a", Stage.Ready))
        compose.onNodeWithContentDescription("Play Tour").performClick()
        compose.onNodeWithText("Try Again").assertDoesNotExist()
        assertEquals(
            listOf(
                "Stop making the video.",
                "The video didn’t finish. Try making it again.",
                "open /v/a.mp4"
            ),
            events
        )
    }

    @Test
    fun `asks its agent to stop once, by name when there are two`() {
        val low = video("a", Stage.Making, VideoQuality.LOW)
        show(low, video("b", Stage.Ready, VideoQuality.HIGH))
        compose.onNodeWithText("Low quality · Tour").assertExists()
        compose.onNodeWithText("High quality · Tour").assertExists()
        compose.onNodeWithText("Stop").performClick()
        compose.onNodeWithText("Stopping…").assertIsNotEnabled()
        assertEquals(listOf("Stop making the video “Tour” (low quality)."), events)
    }

    @Test
    fun `a request for a video says so instead of the command`() {
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ConversationPromptBubble("/explaincast Show checkout --quality high")
            }
        }
        compose.onNodeWithText("Video · High quality").assertExists()
        compose.onNodeWithText("Show checkout").assertExists()
        assertEquals("Show it", PinnedPrompt.said("/explaincast Show it --quality low"))
    }

    @Test
    fun `the button to the end leads to a video that got ready`() {
        compose.setContent {
            LpmTheme(darkTheme = true) {
                JumpToEndButton(
                    count = 2,
                    onClick = { events += "end" },
                    ready = { events += "video" }
                )
            }
        }
        compose.onNodeWithContentDescription("Video ready").performClick()
        assertEquals(listOf("video"), events)
    }

    @Test
    fun `says a video got ready only to a reader further up`() {
        val rows = listOf(ConversationRow.Videos(AgentVideoPlace("p", listOf("a"), 0)))
        val making = listOf(video("a", Stage.Making))
        val done = listOf(video("a", Stage.Ready))
        val away = AgentVideoReady()
        away.read(making, seesEnd = false)
        assertNull(away.row(rows))
        away.read(done, seesEnd = false)
        assertEquals("videos:p", away.row(rows))
        assertNull(away.row(emptyList()))
        away.seen()
        assertNull(away.row(rows))
        val there = AgentVideoReady()
        there.read(making, seesEnd = true)
        there.read(done, seesEnd = true)
        assertNull(there.row(rows))
        val opened = AgentVideoReady()
        opened.read(done, seesEnd = false)
        assertNull(opened.row(rows))
    }
}
