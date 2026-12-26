package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.AnswerVideo.Mark
import cx.lpm.mobile.core.model.AnswerVideo.Stage
import cx.lpm.mobile.core.model.AnswerVideoDepth
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.core.model.ReplyFooter
import cx.lpm.mobile.core.model.ReplyFooterItem
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.media.VideoPlayback
import cx.lpm.mobile.feature.terminal.conversation.AnswerVideoPlayer
import cx.lpm.mobile.feature.terminal.conversation.AnswerVideoSheet
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationAnswer
import cx.lpm.mobile.feature.terminal.conversation.ConversationVideos
import cx.lpm.mobile.feature.terminal.conversation.LocalVideos
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** A video of an answer: its button and strip under the reply, the sheet, and the player. */
@RunWith(RobolectricTestRunner::class)
class AnswerVideoUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val videos = ConversationVideos().apply {
        made = emptyMap()
        ask = { events += "ask $it" }
        refuse = { events += "refuse $it" }
        watch = { events += "watch ${it.id}" }
        start = { item, depth, quality -> events += "start $item ${depth.id} ${quality?.id}" }
        remake = { video, quality -> events += "remake ${video.id} ${quality.id}" }
        remove = { events += "remove ${it.id}" }
    }

    private fun video(stage: Stage, step: Int = 0, quality: VideoQuality = VideoQuality.NORMAL) =
        AnswerVideo(
            id = "v",
            item = "a",
            depth = AnswerVideoDepth.STEPS,
            stage = stage,
            step = step,
            title = "Why twice",
            media = ConversationMedia("/m/v.mp4", ConversationMedia.Kind.Video, duration = 48.2),
            chapters = listOf(Mark(0.0, "Typed"), Mark(22.0, "Again")),
            lines = listOf(Mark(0.0, "First."), Mark(20.0, "Second.")),
            quality = quality
        )

    private fun showAnswer(footer: ReplyFooter = ReplyFooter()) = compose.setContent {
        LpmTheme(darkTheme = true) {
            CompositionLocalProvider(LocalVideos provides videos) {
                ConversationAnswer(
                    text = "Done.",
                    links = ConversationFileLinks(emptyList()),
                    onOpenPath = {},
                    onCompose = {},
                    actions = ConversationActions(
                        replyFooter = { footer },
                        onFork = { events += "fork $it" }
                    ),
                    reply = true,
                    at = "a"
                )
            }
        }
    }

    @Test
    fun `the button asks, then says how it's going, then watches`() {
        showAnswer()
        compose.onNodeWithContentDescription("Explain in a Video").performClick()
        videos.made = mapOf("a" to video(Stage.Making, step = 1))
        compose.onNodeWithContentDescription("Making a Video").assertExists()
        compose.onNodeWithText("Making a video").assertExists()
        compose.onNodeWithText("Recording the voice").assertExists()
        val now = AnswerVideo.Now("Rendering the video", 62.0, System.currentTimeMillis() + 118_000)
        videos.made = mapOf("a" to video(Stage.Making, step = 3).copy(now = now))
        compose.onNodeWithText("62% · about 2 min left").assertExists()
        compose.onNodeWithText("Stop").performClick()
        videos.made = mapOf("a" to video(Stage.Ready))
        compose.onNodeWithText("Why twice").assertExists()
        compose.onNodeWithText("0:48 · 2 chapters").assertExists()
        compose.onNodeWithContentDescription("Watch the Video").performClick()
        compose.onNodeWithText("Watch").performClick()
        videos.made = mapOf("a" to video(Stage.Failed, step = 2))
        compose.onNodeWithText("The video didn’t finish").assertExists()
        compose.onNodeWithText("It stopped while drawing the scenes").assertExists()
        compose.onNodeWithText("Try Again").performClick()
        assertEquals(
            listOf("ask a", "remove v", "watch v", "watch v", "start a steps normal"),
            events
        )
    }

    @Test
    fun `one that could look better can be made again as it is`() {
        videos.made = mapOf("a" to video(Stage.Ready, quality = VideoQuality.LOW))
        showAnswer()
        compose.onNodeWithText("0:48 · Low quality")
            .performTouchInput { longClick() }
        compose.onNodeWithText("Make It in Normal Quality").assertExists()
        compose.onNodeWithText("Make It in High Quality").performClick()
        assertEquals(listOf("remake v high"), events)
    }

    @Test
    fun `a Mac that can't make one says why, and one that never could has no button`() {
        videos.made = null
        showAnswer()
        compose.onNodeWithContentDescription("Explain in a Video").assertDoesNotExist()
        videos.off = "Videos are made on a Mac."
        compose.onNodeWithContentDescription("Explain in a Video").performClick()
        assertEquals(listOf("refuse Videos are made on a Mac."), events)
    }

    @Test
    fun `Fork is in the row, and both move into More when switched off`() {
        showAnswer()
        compose.onNodeWithContentDescription("Fork Session").performClick()
        compose.onNodeWithContentDescription("More").performClick()
        compose.onNodeWithText("Fork Session").assertDoesNotExist()
        compose.onNodeWithText("Explain in a Video").assertDoesNotExist()
        assertEquals(listOf("fork a"), events)
    }

    @Test
    fun `switched off, both are in More`() {
        showAnswer(
            ReplyFooter().with(ReplyFooterItem.VIDEO, shown = false)
                .with(ReplyFooterItem.FORK, shown = false)
        )
        compose.onNodeWithContentDescription("Fork Session").assertDoesNotExist()
        compose.onNodeWithContentDescription("Explain in a Video").assertDoesNotExist()
        compose.onNodeWithContentDescription("More").performClick()
        compose.onNodeWithText("Fork Session").assertExists()
        compose.onNodeWithText("Explain in a Video").performClick()
        assertEquals(listOf("ask a"), events)
    }

    @Test
    fun `the sheet starts the depth tapped, with the last one checked`() {
        compose.setContent {
            LpmTheme(darkTheme = true) {
                AnswerVideoSheet(
                    AnswerVideoDepth.STEPS,
                    VideoQuality.NORMAL,
                    { depth, quality -> events += "pick ${depth.id} ${quality?.id}" }
                ) { events += "closed" }
            }
        }
        compose.onNodeWithText("Step by step").assertIsSelected()
        compose.onNodeWithText("Low").performClick()
        compose.onNodeWithText("Low is the fastest to make.", substring = true).assertExists()
        compose.onNodeWithText("Through the code").performClick()
        compose.waitForIdle()
        assertEquals(listOf("pick code low", "closed"), events)
    }

    @Test
    fun `the player says what's said, goes to a chapter and asks about the moment`() {
        lateinit var playing: VideoPlayback
        compose.setContent {
            LpmTheme(darkTheme = true) {
                AnswerVideoPlayer(
                    video = video(Stage.Ready),
                    media = ConversationMediaActions(),
                    onAsk = { events += it },
                    onAgain = {},
                    onRemake = {},
                    onRemove = {},
                    onDismiss = { events += "closed" }
                ) { path, playback, modifier, _ ->
                    playing = playback
                    playback.seek = { playback.second = it }
                    Column(modifier) { Text("Playing $path") }
                }
            }
        }
        compose.onNodeWithText("Playing /m/v.mp4").assertExists()
        compose.onNodeWithText("First.").assertExists()
        compose.onNodeWithText("Second.").assertDoesNotExist()
        compose.onNodeWithText("Again").performClick()
        compose.onNodeWithText("Second.").assertExists()
        assertEquals(22.0, playing.second, 0.0)
        compose.onNodeWithContentDescription("Video Options").performClick()
        compose.onNodeWithText("Ask About This Moment").performClick()
        compose.waitForIdle()
        assertEquals(listOf("closed", "At 0:22 in the video (“Second.”): "), events)
    }
}
