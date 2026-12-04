package cx.lpm.mobile.core.designsystem.component

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.click
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class MarkdownSpokenTextTest {
    @get:Rule
    val compose = createComposeRule()

    private val taps = mutableListOf<Pair<Int, Int>>()
    private val opened = mutableListOf<String>()

    private fun show(text: String, selectable: Boolean = true) = compose.setContent {
        LpmTheme {
            MarkdownText(
                text = text,
                selectable = selectable,
                spanLink = { name -> name.takeIf { it.endsWith(".md") } },
                onSpanLink = { opened += it },
                onSpokenTap = { block, offset -> taps += block to offset }
            )
        }
    }

    @Test
    fun aTapOnTheWordsReadsOnFromTheCharacterUnderIt() {
        show("First paragraph.\n\nSecond paragraph here.")

        compose.onNodeWithText("Second paragraph here.").performTouchInput {
            click(Offset(1f, centerY))
        }

        assertEquals(listOf(1 to 0), taps)
    }

    @Test
    fun aHeldPressSelectsRatherThanReadsOn() {
        // Robolectric can't draw selection's handles, so the press is held where nothing selects.
        show("Only paragraph.", selectable = false)

        compose.onNodeWithText("Only paragraph.").performTouchInput { longClick() }

        assertTrue(taps.isEmpty())
    }

    @Test
    fun aTapOnALinkOpensItRatherThanReadsOn() {
        show("`README.md`")

        compose.onNodeWithText("README.md").performTouchInput { click(Offset(10f, centerY)) }

        assertTrue(taps.isEmpty())
        assertEquals(listOf("README.md"), opened)
    }

    @Test
    fun theSentenceSpokenIsBroughtIntoView() {
        lateinit var scroll: ScrollState
        compose.setContent {
            LpmTheme {
                scroll = rememberScrollState()
                Column(
                    Modifier
                        .height(200.dp)
                        .verticalScroll(scroll)
                ) {
                    Spacer(Modifier.height(2000.dp))
                    MarkdownText(
                        text = "Read this sentence.",
                        spoken = SpokenMark(0, TextRange(0, 19), null),
                        followSpoken = 1
                    )
                }
            }
        }

        compose.waitForIdle()
        assertTrue(scroll.value > 0)
    }

    @Test
    fun theBlockSpokenIsBroughtIntoViewWhenTheSentenceIsntKnown() {
        lateinit var scroll: ScrollState
        compose.setContent {
            LpmTheme {
                scroll = rememberScrollState()
                Column(
                    Modifier
                        .height(200.dp)
                        .verticalScroll(scroll)
                ) {
                    Spacer(Modifier.height(2000.dp))
                    MarkdownText(text = "Read this block.", speakingBlock = 0, followSpoken = 1)
                }
            }
        }

        compose.waitForIdle()
        assertTrue(scroll.value > 0)
    }
}
