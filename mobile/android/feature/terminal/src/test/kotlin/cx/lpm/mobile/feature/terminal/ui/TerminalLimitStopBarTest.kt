package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.data.mac.KeepAwakeState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.LimitAwake
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.MacKeepAwake
import cx.lpm.mobile.feature.terminal.LimitAwakeNote
import cx.lpm.mobile.feature.terminal.LimitAwakeState
import cx.lpm.mobile.feature.terminal.TerminalLimitStopBar
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The limit bar's way on by itself: in every tab the limit stopped, and the Mac awake for it. */
@RunWith(RobolectricTestRunner::class)
class TerminalLimitStopBarTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val resets = System.currentTimeMillis() / 1000 + 5 * 3600
    private val at = resets * 1000 + 30_000
    private val stop = LimitStop(
        kind = "limit",
        account = "default",
        accountLabel = "Main login",
        window = "weekly",
        model = null,
        resetsAt = resets,
        offer = null,
        firstFree = null,
        continueAt = at,
        alike = 3
    )

    private fun show(stop: LimitStop, awake: LimitAwakeState = LimitAwakeState()) =
        compose.setContent {
            LpmTheme {
                TerminalLimitStopBar(
                    stop = stop,
                    canContinue = false,
                    onContinue = {},
                    onDismiss = {},
                    onContinueAtReset = { all -> events += "continue all=$all" },
                    onCancelContinue = { events += "cancel" },
                    awakeNote = { set, now ->
                        LimitAwakeNote(awake, set, now) { events += "awake ${set.id}" }
                    }
                )
            }
        }

    private fun awake(mode: MacKeepAwake.Mode, held: Boolean = false) = LimitAwakeState(
        KeepAwakeState(
            keepAwake = MacKeepAwake(
                supported = true,
                mode = mode,
                active = mode != MacKeepAwake.Mode.Off,
                agents = 0,
                endsIn = null,
                tailMinutes = 5,
                floor = 20,
                power = MacKeepAwake.Power.Awake
            ),
            endsAt = Instant.ofEpochMilli(at + 300_000)
                .takeIf { mode == MacKeepAwake.Mode.Timed },
            held = if (held) {
                mapOf("c" to LimitAwake.Before(MacKeepAwake.Mode.Off, null, Instant.now()))
            } else {
                emptyMap()
            }
        ),
        "Studio Mac"
    )

    @Test
    fun everyTabTheLimitStoppedCanContinueAtOnce() {
        show(stop)
        compose.onNodeWithText("All 3 agents").performClick()
        assertEquals(listOf("continue all=true"), events)
    }

    @Test
    fun whatIsSetNeedsTheMacAwake() {
        val set = stop.copy(continues = LimitStop.Continues("c", at), alike = null)
        show(set, awake(MacKeepAwake.Mode.Off))
        compose.onNodeWithText("Needs Studio Mac awake, with lpm open").assertExists()
        compose.onNodeWithText("Keep awake until then").performClick()
        assertEquals(listOf("awake c"), events)
    }

    @Test
    fun onceItStaysAwakeTheBarSaysSo() {
        val set = stop.copy(continues = LimitStop.Continues("c", at), alike = null)
        show(set, awake(MacKeepAwake.Mode.Timed, held = true))
        compose.onNodeWithText("Keep awake until then").assertDoesNotExist()
        compose.onNodeWithText(
            "Studio Mac stays awake until then. Keep lpm open. " +
                "Closing a laptop's lid still puts it to sleep."
        ).assertExists()
    }
}
