package cx.lpm.mobile.feature.usage.rows

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ClaudeAccountInfo
import cx.lpm.mobile.core.model.ClaudeInUse
import cx.lpm.mobile.core.model.ClaudeOwnChoice
import cx.lpm.mobile.core.model.LimitWindow
import cx.lpm.mobile.core.model.LimitsSnapshot
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.ProviderLimits
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
class UsageRowsSectionTest {
    @get:Rule
    val compose = createComposeRule()

    private val now = 1_792_065_600_000.0
    private val hour = 3_600_000.0
    private val events = mutableListOf<String>()

    private fun window(used: Double, resetsIn: Double) =
        LimitWindow(used, ((now + resetsIn) / 1000).toLong())

    private val snapshot = LimitsSnapshot(
        mapOf(
            "claude:default" to ProviderLimits(
                "claude",
                "default",
                "Sonnet 4.6",
                window(62.0, 3 * hour),
                window(27.0, 96 * hour),
                now.toLong()
            ),
            "claude:work" to ProviderLimits(
                "claude",
                "work",
                "Opus 4.6",
                window(34.0, 2 * hour),
                window(11.0, 106 * hour),
                now.toLong()
            )
        ),
        claudeEnabled = true,
        nowMs = now
    )
    private val accounts = listOf(
        ClaudeAccountInfo("default", "Main login", null, true, "you@example.com", "max", true),
        ClaudeAccountInfo(
            "work",
            "Work",
            "Work",
            true,
            "you@work.example",
            "max",
            true,
            planLabel = "Max 5x"
        )
    )
    private val storefront = Project.parse(
        Json.parseToJsonElement("""{"name": "storefront"}""").jsonObject
    )

    private fun state(
        inUse: ClaudeInUse?,
        switches: Boolean = false,
        shown: Boolean = true
    ): UsageRowsUiState {
        val rows = usageRows(snapshot, null, accounts, now, now)
        return UsageRowsUiState(
            rows = rows.map {
                UsageRowItem(
                    it,
                    when (it.account) {
                        inUse?.current -> UsageAccountMark.Current
                        null -> null
                        else -> UsageAccountMark.Standby
                    }
                )
            },
            inUse = inUse,
            switches = switches,
            now = now,
            macNow = now,
            shown = shown
        )
    }

    private fun show(state: UsageRowsUiState) = compose.setContent {
        LpmTheme {
            UsageRowsSection(
                state = state,
                onDetails = { events += "details" },
                onSwitch = if (state.switches) ({ events += "switch $it" }) else null
            )
        }
    }

    @Test
    fun aLimitThatIsUsedUpSaysWhenItIsBack() {
        val out = snapshot.entries.getValue("claude:work")
            .copy(fiveHour = window(100.0, 1.2 * hour))
        val rows = usageRows(
            snapshot.copy(entries = snapshot.entries + ("claude:work" to out)),
            null,
            accounts,
            now,
            now
        )
        show(state(null).copy(rows = rows.map { UsageRowItem(it, null) }))
        compose.onNodeWithContentDescription("Work").assert(
            SemanticsMatcher.expectValue(
                SemanticsProperties.StateDescription,
                "100% of the 5-hour window used, resets in 1h 12m; weekly 11% used"
            )
        )
    }

    @Test
    fun aWindowAboutToRunOutIsReadOutWithIt() {
        show(state(ClaudeInUse("default", emptyList(), null, pinned = false)))
        compose.onNodeWithContentDescription("Main login, in use").assert(
            SemanticsMatcher.expectValue(
                SemanticsProperties.StateDescription,
                "62% of the 5-hour window used, runs out in ~1h 14m, before its reset; " +
                    "weekly 27% used"
            )
        )
    }

    @Test
    fun aRowWithoutLimitsSaysWhy() {
        val personal = usageRows(
            snapshot,
            null,
            accounts + accounts[1].copy(id = "personal", label = "Personal", name = "Personal"),
            now,
            now
        ).first { it.account == "personal" }
        val rows = listOf(
            UsageRowItem(personal, null),
            UsageRowItem(personal.copy(id = "claude:out", label = "Old", signedOut = true), null)
        )
        show(state(null).copy(rows = rows, claudeOff = true))
        compose.onNodeWithContentDescription("Personal").performClick()
        compose.onNodeWithText("Claude's 5-hour and weekly limits are off.").assertExists()
        compose.onNodeWithContentDescription("Old").assert(
            SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "Signed out")
        ).performClick()
        compose.onNodeWithText(
            "Signed out. Sign in on your Mac, in Settings › Accounts & usage."
        ).assertExists()
    }

    @Test
    fun tappingARowShowsBothWindowsAndTappingAgainHidesThem() {
        show(state(ClaudeInUse("default", listOf("work"), null, pinned = false)))
        compose.onNodeWithText("USAGE").assertExists()
        compose.onNodeWithContentDescription("Work, pool").assertExists()
        compose.onNodeWithContentDescription("Main login, in use").assertExists()

        compose.onNodeWithContentDescription("Work, pool").performClick()
        compose.onNodeWithText("MAX 5X").assertExists()
        compose.onNodeWithText("you@work.example").assertExists()
        compose.onNodeWithText("The main accounts can switch to this account").assertExists()

        compose.onNodeWithContentDescription("Work, pool").performClick()
        compose.waitForIdle()
        compose.onNodeWithText("MAX 5X").assertDoesNotExist()
    }

    @Test
    @Config(qualifiers = "w360dp")
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun aLongNameKeepsItsRoomAndTheNumbersMoveUnderIt() {
        val all = state(inUse = null)
        val long = "Client account at Acme Studios"
        val (first, second) = all.rows.map { it.row }
        val rows = listOf(first.copy(label = long), second).map { UsageRowItem(it, null) }
        show(all.copy(rows = rows))
        val tall = compose.onNodeWithContentDescription(long).fetchSemanticsNode().size.height
        val short = compose.onNodeWithContentDescription(second.label)
            .fetchSemanticsNode().size.height
        assertTrue("$tall, $short", tall > short)
    }

    @Test
    fun theOtherAccountsOpenInPlaceAndFoldAgain() {
        val all = state(ClaudeInUse("default", listOf("work"), null, pinned = false))
        val (shown, folded) = all.rows.partition { it.mark == UsageAccountMark.Current }
        show(all.copy(rows = shown, folded = folded + folded.map { other(it) }))
        compose.onNodeWithContentDescription("Main login, in use").assertExists()
        compose.onNodeWithContentDescription("Work, pool").assertDoesNotExist()

        compose.onNodeWithText("2 more accounts").performClick()
        compose.onNodeWithContentDescription("Work, pool").assertExists()

        compose.onNodeWithText("Show fewer").performClick()
        compose.onNodeWithContentDescription("Work, pool").assertDoesNotExist()
        compose.onNodeWithText("2 more accounts").assertExists()
    }

    private fun other(item: UsageRowItem) =
        item.copy(row = item.row.copy(id = "claude:other", label = "Other"), mark = null)

    @Test
    fun theRowsStayHiddenUntilTheListAboveHasLoaded() {
        show(state(ClaudeInUse("default", listOf("work"), null, pinned = false), shown = false))
        compose.onNodeWithContentDescription("Work, pool").assertDoesNotExist()
    }

    @Test
    fun detailsOpensTheUsageScreen() {
        show(state(ClaudeInUse("default", listOf("work"), null, pinned = false)))
        compose.onNodeWithText("Details").performClick()
        assertEquals(listOf("details"), events)
    }

    @Test
    fun onAProjectAnExpandedAccountSwitchesIt() {
        val inUse = ClaudeInUse("default", listOf("work"), storefront, pinned = false)
        show(state(inUse, switches = true))
        compose.onNodeWithContentDescription("Work, pool").performClick()
        compose.onNodeWithText("New sessions in storefront").assertExists()
        compose.onNodeWithText("Switch to Work").performClick()
        compose.onNodeWithContentDescription("Work, pool").performClick()

        compose.onNodeWithContentDescription("Main login, in use").performClick()
        compose.onNodeWithText("Always use Main login").performClick()
        assertEquals(listOf("switch work", "switch default"), events)
    }

    @Test
    fun aLongPressOffersTheSwitchAndAPinnedAccountCantBePickedAgain() {
        val pinned =
            ClaudeInUse("work", emptyList(), storefront.withClaude(ClaudeOwnChoice("work")), true)
        show(state(pinned, switches = true))
        compose.onNodeWithContentDescription("Work, in use").performTouchInput { longClick() }
        compose.onNodeWithText("Switch to Work").assertExists()
        compose.onNodeWithText("Switch to Work").performClick()
        assertEquals(emptyList<String>(), events)
    }
}
