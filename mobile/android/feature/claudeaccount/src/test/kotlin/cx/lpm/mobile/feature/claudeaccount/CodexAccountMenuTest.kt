package cx.lpm.mobile.feature.claudeaccount

import androidx.compose.foundation.layout.Box
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AccountLimit
import cx.lpm.mobile.core.model.CodexAccounts
import cx.lpm.mobile.core.model.Project
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class CodexAccountMenuTest {
    @get:Rule
    val compose = createComposeRule()

    private val picks = mutableListOf<String?>()

    private val accounts = CodexAccounts.parse(
        Json.parseToJsonElement(
            """
            {"accounts": [
              {"id": "default", "signedIn": true, "email": "you@example.com", "plan": "Pro"},
              {"id": "team", "label": "Team", "signedIn": true, "plan": "Business"},
              {"id": "side", "label": "Side", "signedIn": true, "sameAs": "team"},
              {"id": "old", "label": "Old laptop", "signedIn": false}
            ]}
            """
        ).jsonObject
    )

    private fun project(json: String) = Project.parse(Json.parseToJsonElement(json).jsonObject)

    private fun show(
        project: Project = project("""{"name": "storefront"}"""),
        accounts: CodexAccounts = this.accounts,
        parentAccount: String? = null,
        limits: Map<String, AccountLimit> = emptyMap()
    ) = compose.setContent {
        LpmTheme {
            Box {
                ContextMenu(expanded = true, onDismissRequest = {}) {
                    CodexAccountMenu(
                        state = CodexAccountMenuUiState(
                            accounts = accounts,
                            project = project,
                            parentAccount = parentAccount,
                            usage = mapOf(
                                "default" to "5h 19% · 7d 96%",
                                "team" to "5h 8% · 7d 23%"
                            ),
                            limits = limits
                        ),
                        onPick = { picks += it }
                    )
                }
            }
        }
    }

    private fun open() = compose.onNodeWithText("Codex Account").performClick()

    private fun checked(title: String) = hasText(title) and hasContentDescription("selected")

    @Test
    fun hiddenUntilTheMacHasAnAccountBeyondTheMainLogin() {
        show(accounts = CodexAccounts(accounts.accounts.take(1)))
        compose.onNodeWithText("Codex Account").assertDoesNotExist()
    }

    @Test
    fun anOriginalPicksBetweenTheMainLoginAndTheAddedAccounts() {
        show()
        open()
        compose.onNode(checked("Main login")).assertExists()
        listOf(
            "Team",
            "5h 8% · 7d 23%",
            "Side",
            "Same login as Team",
            "Old laptop",
            "Not signed in"
        )
            .forEach { compose.onNodeWithText(it).assertExists() }
        compose.onNodeWithText("Same as parent").assertDoesNotExist()

        compose.onNodeWithText("Team").performClick()
        assertEquals(listOf<String?>("team"), picks)
    }

    @Test
    fun anAccountAtItsLimitSaysSoTheCheckedOneToo() {
        show(
            limits = mapOf(
                "default" to AccountLimit("96% of weekly limit, resets in 2d 10h", hit = false),
                "team" to AccountLimit("5-hour limit hit, resets in 1h 45m", hit = true)
            )
        )
        open()
        compose.onNode(
            hasText("5h 8% · 7d 23%\n5-hour limit hit, resets in 1h 45m") and
                hasContentDescription("warning")
        ).assertExists()
        compose.onNode(
            checked("Main login") and
                hasText("5h 19% · 7d 96%\n96% of weekly limit, resets in 2d 10h")
        ).assertExists()
    }

    @Test
    fun theProjectsOwnAccountIsChecked() {
        show(project = project("""{"name": "storefront", "codexAccount": "team"}"""))
        open()
        compose.onNode(checked("Team")).assertExists()
        compose.onNode(checked("Main login")).assertDoesNotExist()
        compose.onNodeWithText("Main login").performClick()
        assertEquals(listOf<String?>(""), picks)
    }

    @Test
    fun anAccountRemovedOnTheMacIsStillTheOneChecked() {
        show(project = project("""{"name": "storefront", "codexAccount": "gone"}"""))
        open()
        compose.onNode(checked("Main login")).assertDoesNotExist()
        compose.onNode(checked("Removed account")).performClick()
        assertEquals(emptyList<String?>(), picks)
    }

    @Test
    fun aCopyFollowsItsParentUntilItHasAChoiceOfItsOwn() {
        show(
            project = project("""{"name": "storefront-2", "parentName": "storefront"}"""),
            parentAccount = "team"
        )
        open()
        compose.onNode(checked("Same as parent")).assertExists()
        compose.onNode(checked("Main login")).assertDoesNotExist()
        compose.onNodeWithText("Main login").performClick()
        assertEquals(listOf<String?>(""), picks)
    }

    @Test
    fun aCopyOnTheMainLoginCanFollowItsParentAgain() {
        show(
            project = project(
                """{"name": "storefront-2", "parentName": "storefront", "codexAccount": ""}"""
            ),
            parentAccount = "team"
        )
        open()
        compose.onNode(checked("Main login")).assertExists()
        // What following the parent would use.
        compose.onNode(hasText("Same as parent") and hasText("Team")).performClick()
        assertEquals(listOf<String?>(null), picks)
    }
}
