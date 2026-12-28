package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.v2.createComposeRule
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.conversation.ConversationDayDivider
import cx.lpm.mobile.feature.terminal.conversation.nextMidnight
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** A chat left open overnight names its days again. */
@RunWith(RobolectricTestRunner::class)
class ConversationDayUiTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun `names a day again once it's over`() {
        val day = LocalDate.of(2026, 12, 2)
        var today by mutableStateOf(day)
        compose.setContent {
            LpmTheme { ConversationDayDivider(day, today = today) }
        }
        compose.onNode(hasContentDescription("Today")).assertExists()
        today = day.plusDays(1)
        compose.onNode(hasContentDescription("Yesterday")).assertExists()
    }

    @Test
    fun `a day ends at midnight where the phone is`() {
        val now = Instant.parse("2026-12-02T20:30:00Z").toEpochMilli()
        assertEquals(
            Instant.parse("2026-12-03T00:00:00Z").toEpochMilli(),
            nextMidnight(now, ZoneId.of("UTC"))
        )
        assertEquals(
            Instant.parse("2026-12-03T05:00:00Z").toEpochMilli(),
            nextMidnight(now, ZoneId.of("America/New_York"))
        )
    }
}
