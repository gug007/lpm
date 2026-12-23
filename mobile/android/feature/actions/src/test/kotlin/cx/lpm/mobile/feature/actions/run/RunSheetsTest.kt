package cx.lpm.mobile.feature.actions.run

import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertHasNoClickAction
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.BackgroundRunInfo
import cx.lpm.mobile.core.model.TestReport
import cx.lpm.mobile.feature.actions.action
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w412dp-h915dp")
class RunSheetsTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun runWaitsForTheRequiredInputs() {
        val submitted = mutableListOf<Map<String, String>>()
        val newPost = action(
            """{"name":"new-post","label":"New post","inputs":[""" +
                """{"key":"title","label":"Title","required":true,"placeholder":"Post title"},""" +
                """{"key":"kind","label":"Kind","type":"radio","options":[""" +
                """{"value":"draft","label":"Draft"},""" +
                """{"value":"live","label":"Live"}]}]}"""
        )
        compose.setContent {
            LpmTheme { ActionInputsSheet(newPost, onSubmit = { submitted += it }, onDismiss = {}) }
        }
        compose.onNodeWithText("Run").assertIsNotEnabled()
        compose.onNodeWithText("Post title").performTextInput("Hello")
        compose.onNodeWithText("Live").performClick()
        compose.onNodeWithText("Run").assertIsEnabled().performClick()
        compose.waitForIdle()
        assertEquals(listOf(mapOf("title" to "Hello", "kind" to "live")), submitted)
    }

    @Test
    fun aConfirmedActionReadsNext() {
        val deploy = action(
            """{"name":"d","label":"Deploy","confirm":true,"inputs":[{"key":"env",""" +
                """"default":"prod"}]}"""
        )
        compose.setContent { LpmTheme { ActionInputsSheet(deploy, onSubmit = {}, onDismiss = {}) } }
        compose.onNodeWithText("Next").assertIsEnabled()
    }

    @Test
    fun backgroundRunRowsShowWhereEachStands() {
        val opened = mutableListOf<String>()
        fun row(id: String, status: RunStatus, running: Boolean) =
            BackgroundRunRow(BackgroundRunInfo(id, "storefront", "Run $id", 0), status, running)
        compose.setContent {
            LpmTheme {
                BackgroundRunsList(
                    listOf(
                        row("a", RunStatus.Running, true),
                        row("b", RunStatus.Done, false),
                        row("c", RunStatus.NotStarted("nope"), false),
                        row("d", RunStatus.Failed("exit 1"), false)
                    )
                ) { opened += it.runId }
            }
        }
        compose.onNodeWithText("Background runs", ignoreCase = true).assertExists()
        compose.onNodeWithText("Running").assertExists()
        compose.onNodeWithText("Done").assertExists()
        compose.onNodeWithText("Couldn't start").assertExists()
        compose.onNodeWithText("Failed").assertExists()
        compose.onNodeWithText("Run b").performClick()
        assertEquals(listOf("b"), opened)
    }

    @Test
    fun aFailedTestOpensItsFileWhereThePhoneCanGetToIt() {
        val report = TestReport(
            failedLabel = "1 failed, 1 not run",
            passedLabel = "4 passed",
            failures = listOf(
                TestReport.Failure("cart > adds", "src/cart.test.ts", 12, "expected 1 to be 2", ""),
                TestReport.Failure(
                    "src/pay.test.ts",
                    "src/pay.test.ts",
                    null,
                    "No module",
                    "Not run"
                )
            ),
            passes = listOf(TestReport.Pass("src/list.test.ts", 4)),
            passesNote = "And 2 more"
        )
        val opened = mutableListOf<String>()
        var reaches by mutableStateOf(true)
        var tab by mutableStateOf(TestReport.Tab.Failed)
        compose.setContent {
            LpmTheme {
                Column {
                    TestReportTabs(report, tab, onPick = { tab = it })
                    if (tab == TestReport.Tab.Failed) {
                        val open = { failure: TestReport.Failure ->
                            opened += failure.place
                        }
                        TestFailuresList(report, open.takeIf { reaches })
                    } else {
                        TestPassesList(report)
                    }
                }
            }
        }
        compose.onNodeWithText("cart > adds").assertExists()
        compose.onNodeWithText("expected 1 to be 2").assertExists()
        compose.onNodeWithText("Not run").assertExists()
        compose.onNodeWithText("src/cart.test.ts:12").performClick()
        assertEquals(listOf("src/cart.test.ts:12"), opened)
        compose.onAllNodesWithText("src/pay.test.ts").assertCountEquals(2)

        reaches = false
        compose.onNodeWithText("src/cart.test.ts:12").assertHasNoClickAction()
        compose.onAllNodesWithText("src/pay.test.ts").assertCountEquals(1)

        compose.onNodeWithText("4 passed").performClick()
        compose.onNodeWithText("src/list.test.ts").assertExists()
        compose.onNodeWithText("4").assertExists()
        compose.onNodeWithText("And 2 more").assertExists()
    }
}
