package cx.lpm.mobile.feature.usage.stats

import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import cx.lpm.mobile.core.data.usage.EarlierUsage.Answer
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentStats
import cx.lpm.mobile.core.model.UsageBreakdown
import cx.lpm.mobile.core.model.UsageDaily
import cx.lpm.mobile.core.model.UsageMachine
import cx.lpm.mobile.core.model.UsageSession
import cx.lpm.mobile.core.model.UsageSource
import cx.lpm.mobile.core.model.UsageTokens
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class StatsScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val now = 1_792_065_600_000L

    private fun tokens(total: Long) = UsageTokens(
        inputTokens = total - total / 50,
        cachedInputTokens = total / 2,
        cacheCreationInputTokens = 0,
        cacheCreation1hInputTokens = 0,
        cacheReadInputTokens = total / 2,
        outputTokens = total / 50,
        reasoningTokens = total / 500,
        totalTokens = total
    )

    private val stats = AgentStats(
        generatedAt = now,
        days = 7,
        sessions = 12,
        totals = tokens(9_000_000),
        providers = listOf(
            UsageBreakdown("claude", "Claude Code", 9, tokens(8_000_000), null, false),
            UsageBreakdown("codex", "Codex", 3, tokens(1_000_000), null, false)
        ),
        projects = listOf(
            UsageBreakdown("storefront", "storefront", 1, tokens(9_000_000), null, false)
        ),
        models = listOf(
            UsageBreakdown("claude-opus-4-6", "", 9, tokens(8_000_000), "claude", false)
        ),
        daily = listOf(
            UsageDaily("2026-10-14", 5_000_000, 0, 5_000_000),
            UsageDaily("2026-10-15", 3_000_000, 1_000_000, 4_000_000)
        ),
        recentSessions = listOf(
            UsageSession(
                "claude",
                "storefront",
                "claude-opus-4-6",
                now - 7_200_000,
                now - 7_200_000,
                tokens(2_000)
            )
        ),
        sources = listOf(UsageSource("claude", 1_204))
    )

    private fun show(state: StatsUiState) = compose.setContent {
        LpmTheme {
            StatsScreen(
                state = state,
                onBack = { events += "back" },
                onRefresh = {},
                onSelect = { events += "select $it" },
                onRetry = { events += "retry" }
            )
        }
    }

    @Test
    fun theLoadedStatsReadLikeTheDesktop() {
        show(StatsUiState(days = 7, body = StatsBody.Loaded(stats, dimmed = false), now = now))
        compose.onNodeWithText("TOTAL TOKENS").assertExists()
        compose.onAllNodesWithText("9.0M").assertCountEquals(2)
        compose.onNodeWithText("≈ $25 API cost").assertExists()
        compose.onNodeWithText("Across 1 project · 1 model").assertExists()
        compose.onNodeWithText("Token activity").assertExists()
        compose.onNodeWithText("9 sessions · 89%").performScrollTo().assertExists()
        compose.onNodeWithText("Recent sessions").performScrollTo().assertExists()
        compose.onNodeWithText("1,204 local history files scanned").performScrollTo().assertExists()
    }

    @Test
    fun aProjectListsItsCopiesAndASessionItsCost() {
        val projects = listOf("storefront", "storefront-fix", "Removed projects/old-api").map {
            UsageBreakdown(it, it, 2, tokens(3_000_000), null, false)
        }
        val loaded = stats.copy(
            projects = projects,
            copies = mapOf("storefront-fix" to "storefront")
        )
        show(StatsUiState(days = 7, body = StatsBody.Loaded(loaded, dimmed = false), now = now))
        compose.onNodeWithText("Across 2 projects · 1 model").assertExists()
        compose.onNodeWithText("storefront-fix").assertDoesNotExist()
        compose.onNodeWithText("+ 1 copy").performScrollTo().performClick()
        compose.onNodeWithText("storefront-fix").assertExists()
        compose.onNodeWithText("2 sessions · old-api").assertExists()
        compose.onNodeWithContentDescription("$0.01 API cost").assertExists()
    }

    @Test
    fun aTappedDaySaysItsNumbersUntilTappedAgain() {
        show(StatsUiState(days = 7, body = StatsBody.Loaded(stats, dimmed = false), now = now))
        val day = compose.onNodeWithContentDescription("Thu, Oct 15, 4.0M")
        compose.onNodeWithText("Thu, Oct 15").assertDoesNotExist()
        day.performScrollTo().performClick().assertIsSelected()
        compose.onNodeWithText("Thu, Oct 15").assertExists()
        compose.onNodeWithText("3.0M").assertExists()
        compose.onNodeWithText("4.0M").assertExists()
        day.performClick()
        compose.onNodeWithText("Thu, Oct 15").assertDoesNotExist()
    }

    @Test
    fun picksAPeriodAndGoesBack() {
        show(StatsUiState(days = 7, body = StatsBody.Loaded(stats, dimmed = false), now = now))
        compose.onNodeWithText("Today").performClick()
        compose.onNodeWithText("All time").performClick()
        compose.onNodeWithContentDescription("Back").performClick()
        assertEquals(listOf("select 1", "select 0", "back"), events)
    }

    @Test
    fun aFailureOffersToTryAgain() {
        show(StatsUiState(body = StatsBody.Failed("Couldn't load stats.")))
        compose.onNodeWithText("Couldn't load stats").assertExists()
        compose.onNodeWithText("Try Again").performClick()
        assertEquals(listOf("retry"), events)
    }

    private fun showEmpty(
        days: Int,
        earlier: Answer,
        machine: String = "all",
        machines: List<UsageMachine> = emptyList()
    ) {
        val empty = stats.copy(
            days = days,
            totals = tokens(0),
            sources = emptyList(),
            machines = machines
        )
        show(
            StatsUiState(
                days = days,
                machine = machine,
                body = StatsBody.Loaded(empty, dimmed = false),
                now = now,
                earlier = earlier
            )
        )
    }

    @Test
    fun noUsageYetSaysWhereItComesFrom() {
        showEmpty(1, Answer.Never)
        compose.onNodeWithText("No local agent usage yet").assertExists()
        compose.onNodeWithText(
            "lpm reads token counts from Claude Code and Codex session histories. " +
                "Usage shows up here after an agent runs in one of your local projects."
        ).assertExists()
        compose.onNodeWithText("Codex").assertExists()
        compose.onNodeWithText("0 local history files scanned").assertExists()
    }

    @Test
    fun anEmptyDayOffersThePeriodWithUsage() {
        showEmpty(1, Answer.Period(7))
        compose.onNodeWithText("No agent usage today").assertExists()
        compose.onNodeWithText(
            "Claude Code and Codex haven't run in your local projects since midnight. " +
                "Earlier days are still here."
        ).assertExists()
        compose.onNodeWithText("See the last 7 days").performClick()
        assertEquals(listOf("select 7"), events)
    }

    @Test
    fun earlierDaysArePromisedOnlyOnceKnown() {
        showEmpty(1, Answer.Unknown)
        compose.onNodeWithText("No agent usage today").assertExists()
        compose.onNodeWithText("Earlier days", substring = true).assertDoesNotExist()
        compose.onNodeWithText("See ", substring = true).assertDoesNotExist()
    }

    @Test
    fun anEmptyWeekNamesTheComputersItSpeaksOf() {
        val studio = UsageMachine("local", "Studio", "macos", false, true, true, null, null)
        val laptop = studio.copy(id = "aaaaaaaa", local = false, connected = false)
        showEmpty(7, Answer.Period(0), machines = listOf(studio, laptop))
        compose.onNodeWithText("No agent usage in the last 7 days").assertExists()
        compose.onNodeWithText("in your projects on 1 of your 2 Macs since", substring = true)
            .assertExists()
        compose.onNodeWithText("See all time").performClick()
        assertEquals(listOf("select 0"), events)
    }

    @Test
    fun theModelsShowFourUntilAskedForAll() {
        val models = listOf("fable-5", "opus-4-6", "sonnet-5", "haiku-4-5").map {
            UsageBreakdown("claude-$it", "", 1, tokens(1_000_000), "claude", false)
        } + UsageBreakdown("glm-4.6", "", 1, tokens(1_000), "claude", false)
        val loaded = stats.copy(models = models)
        show(StatsUiState(days = 7, body = StatsBody.Loaded(loaded, dimmed = false), now = now))
        compose.onNodeWithText("Across 1 project · 5 models").assertExists()
        compose.onNodeWithContentDescription("Fable 5, Claude Code").performScrollTo()
        compose.onNodeWithText("glm-4.6").assertDoesNotExist()
        compose.onNodeWithText("Show all (5)").performScrollTo().performClick()
        compose.onNodeWithText("glm-4.6").performScrollTo().assertExists()
        compose.onNodeWithText("No known price").assertExists()
        compose.onNodeWithText("Show less").performScrollTo().performClick()
        compose.onNodeWithText("glm-4.6").assertDoesNotExist()
    }
}
