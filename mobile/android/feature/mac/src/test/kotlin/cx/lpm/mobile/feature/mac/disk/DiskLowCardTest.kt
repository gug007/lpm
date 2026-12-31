package cx.lpm.mobile.feature.mac.disk

import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.data.mac.DiskState
import cx.lpm.mobile.core.data.push.DiskNotice
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.MacDisk
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class DiskLowCardTest {
    @get:Rule
    val compose = createComposeRule()

    private var freed = 0
    private var closed = 0
    private val low = MacDisk(
        low = true,
        free = 14_200_000_000,
        comesBack = MacDisk.ComesBack(37_200_000_000, emptyList())
    )

    private fun show(state: DiskState, ready: Boolean = true) = compose.setContent {
        LpmTheme {
            DiskLowCard(
                DiskUiState(state, macLabel = "Studio", ready = ready),
                onFree = { freed++ },
                onClose = { closed++ }
            )
        }
    }

    @Test
    fun itOffersToFreeWhatComesBack() {
        show(DiskState(low))
        compose.onNodeWithText("Studio is low on disk space").assertExists()
        compose.onNodeWithText("Free 37.2 GB…").performClick()
        assertEquals(1, freed)
    }

    @Test
    fun awayFromTheMacTheButtonRests() {
        show(DiskState(low), ready = false)
        compose.onNodeWithText("Free 37.2 GB…").assertIsNotEnabled()
    }

    @Test
    fun itGoesWhenThereIsRoomAgain() {
        show(DiskState(low.copy(low = false)))
        compose.onNodeWithText("Studio is low on disk space").assertDoesNotExist()
    }

    @Test
    fun anOlderMacsWordsHaveNoButtonAndClose() {
        show(DiskState(notice = DiskNotice("Studio is low on disk space", "21 GB is free.")))
        compose.onNodeWithText("21 GB is free.").assertExists()
        compose.onNodeWithContentDescription("Close").performClick()
        assertEquals(1, closed)
    }
}
