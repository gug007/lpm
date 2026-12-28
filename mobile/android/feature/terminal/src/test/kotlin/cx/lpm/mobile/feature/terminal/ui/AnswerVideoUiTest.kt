package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.VideoPlaces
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
import cx.lpm.mobile.core.testing.InMemoryDataStore
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.media.LocalVideoPlaces
import cx.lpm.mobile.core.ui.media.VideoPlayback
import cx.lpm.mobile.feature.terminal.conversation.AnswerVideoPlayer
import cx.lpm.mobile.feature.terminal.conversation.AnswerVideoSheet
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationAnswer
import cx.lpm.mobile.feature.terminal.conversation.ConversationVideos
import cx.lpm.mobile.feature.terminal.conversation.LocalVideos
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** A video of an answer: its button and player under the reply, the sheet, and the player. */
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
        remove = { events += "remove $it" }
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

    private fun showAnswer(footer: ReplyFooter = ReplyFooter(), places: VideoPlaces? = null) =
        compose.setContent {
            LpmTheme(darkTheme = true) {
                CompositionLocalProvider(
                    LocalVideos provides videos,
                    LocalVideoPlaces provides places
                ) {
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
    fun `the button asks, and the player under the reply says how it's going, then plays`() {
        showAnswer()
        compose.onNodeWithContentDescription("Explain in a Video").performClick()
        videos.made = mapOf("a" to video(Stage.Making, step = 1))
        compose.onNodeWithContentDescription("Making a Video").assertExists()
        compose.onNodeWithText("Making a video of this answer").assertExists()
        compose.onNodeWithText("Recording the voice", substring = true).assertExists()
        val now = AnswerVideo.Now("Rendering the video", 62.0, System.currentTimeMillis() + 118_000)
        videos.made = mapOf("a" to video(Stage.Making, step = 3).copy(now = now))
        compose.onNodeWithText("62%", substring = true).assertExists()
        compose.onNodeWithText("2 min left", substring = true).assertExists()
        compose.onNodeWithText("Stop").performClick()
        videos.made = mapOf("a" to video(Stage.Ready))
        compose.onNodeWithText("Why twice").assertExists()
        compose.onNodeWithContentDescription("Explain in a Video").assertDoesNotExist()
        compose.onNodeWithText("Make It Sharper").assertDoesNotExist()
        compose.onNodeWithContentDescription("Play Why twice").performClick()
        videos.made = mapOf("a" to video(Stage.Failed, step = 2))
        compose.onNodeWithContentDescription("The video didn’t finish").assertExists()
        compose.onNodeWithText("It stopped while drawing the scenes").assertExists()
        compose.onNodeWithText("Try Again").performClick()
        compose.onNodeWithContentDescription("Dismiss").performClick()
        assertEquals(
            listOf("ask a", "remove v", "watch v", "start a steps normal", "remove v"),
            events
        )
    }

    @Test
    fun `a finished one that's back says the newer one didn't finish, until that's dismissed`() {
        val unfinished = AnswerVideo.Unfinished("v2", "It stopped while recording the voice")
        videos.made = mapOf("a" to video(Stage.Ready).copy(unfinished = unfinished))
        showAnswer()
        compose.onNodeWithContentDescription("Play Why twice").assertExists()
        compose.onNodeWithText(
            "The new video didn’t finish · It stopped while recording the voice"
        ).assertExists()
        compose.onNodeWithContentDescription("Dismiss").performClick()
        videos.made = mapOf("a" to video(Stage.Ready))
        compose.onNodeWithContentDescription("Dismiss").assertDoesNotExist()
        assertEquals(listOf("remove v2"), events)
    }

    @Test
    fun `one left partway says how much is left, and goes on from there`() {
        val scope = CoroutineScope(Dispatchers.Unconfined)
        val places = VideoPlaces(AppPreferences(InMemoryDataStore(), scope))
        videos.made = mapOf("a" to video(Stage.Ready))
        showAnswer(places = places)
        compose.onNodeWithContentDescription("Play Why twice")
            .assert(SemanticsMatcher.keyNotDefined(SemanticsProperties.StateDescription))
        places.keep("/m/v.mp4", 17.0, 48.2, settled = true)
        compose.onNodeWithContentDescription("Play Why twice")
            .assert(
                SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "0:31 left")
            )
    }

    @Test
    fun `one that could look better can be made again as it is`() {
        videos.made = mapOf("a" to video(Stage.Ready, quality = VideoQuality.LOW))
        showAnswer()
        compose.onNodeWithText("Make It Sharper").performClick()
        compose.onNodeWithContentDescription("Video Options").performClick()
        compose.onNodeWithText("Make It in Normal Quality").assertExists()
        compose.onNodeWithText("Make It in High Quality").performClick()
        assertEquals(listOf("remake v normal", "remake v high"), events)
    }

    @Test
    fun `a Mac that can't make one says why, and one that never could has no button`() {
        videos.made = null
        showAnswer()
        compose.onNodeWithContentDescription("Explain in a Video").assertDoesNotExist()
        videos.off = "Videos need Claude Code or Codex"
        compose.onNodeWithContentDescription("Explain in a Video").performClick()
        assertEquals(listOf("refuse Videos need Claude Code or Codex"), events)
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

    private fun showSheet(quality: VideoQuality?, uris: UriHandler? = null) = compose.setContent {
        LpmTheme(darkTheme = true) {
            CompositionLocalProvider(
                LocalUriHandler provides (uris ?: LocalUriHandler.current)
            ) {
                AnswerVideoSheet(
                    AnswerVideoDepth.STEPS,
                    quality,
                    { depth, picked -> events += "start ${depth.id} ${picked?.id}" }
                ) { events += "closed" }
            }
        }
    }

    @Test
    fun `the sheet picks a depth and a quality, then its button starts the video`() {
        showSheet(VideoQuality.NORMAL)
        compose.onNodeWithText("Step by step").assertIsSelected()
        compose.onNodeWithText("Normal").assertIsSelected()
        compose.onNodeWithText("On-screen text is checked").assertExists()
        compose.onNodeWithText("Low").performClick()
        compose.onNodeWithText("On-screen text isn’t checked").assertExists()
        compose.onNodeWithText("Main idea").performClick()
        compose.onNodeWithText("Main idea").assertIsSelected()
        compose.onNodeWithText("Make a 1 min video").assertExists()
        compose.onNodeWithText("Through the code").performClick()
        assertEquals(emptyList<String>(), events)
        compose.onNodeWithText("Make a 2–3 min video").performScrollTo().performClick()
        compose.waitForIdle()
        assertEquals(listOf("start code low", "closed"), events)
    }

    @Test
    fun `the sheet has no quality to pick where the Mac can't be asked for one`() {
        showSheet(quality = null)
        compose.onNodeWithText("Picture quality").assertDoesNotExist()
        compose.onNodeWithText("Make a 2–3 min video").performScrollTo().performClick()
        compose.waitForIdle()
        assertEquals(listOf("start steps null", "closed"), events)
    }

    @Test
    fun `the sheet opens the lesson and stays up`() {
        showSheet(
            VideoQuality.NORMAL,
            object : UriHandler {
                override fun openUri(uri: String) {
                    events += uri
                }
            }
        )
        compose.onNodeWithContentDescription("Watch the lesson, 2:06").performClick()
        assertEquals(listOf("https://www.youtube.com/watch?v=cMpDHIUvYr0"), events)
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
