package cx.lpm.mobile.feature.commands.other

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.SkillChanges
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.feature.commands.R
import cx.lpm.mobile.feature.commands.demoSession
import cx.lpm.mobile.feature.commands.settle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** What a skill's update would change, as its screen reads and words it (iOS SkillChangesTests). */
@RunWith(RobolectricTestRunner::class)
class SkillChangesTest {
    @get:Rule(order = 0)
    val main = MainDispatcherRule()

    @get:Rule(order = 1)
    val compose = createComposeRule()

    private val resources = ApplicationProvider.getApplicationContext<Context>().resources

    @Test
    fun `the screen reads the new version as it opens`() = runTest {
        val t = demoSession()
        val vm = SkillChangesViewModel("storefront", "find-docs", SessionKey.Live, t.sessions)
        assertTrue(vm.uiState.value.loading)
        t.settle()
        val state = vm.uiState.value
        assertNotNull(state.changes?.diff)
        assertNull(state.problem)

        val none = SkillChangesViewModel("storefront", "nope", SessionKey.Live, t.sessions)
        t.settle()
        assertEquals(
            "/nope has no source lpm can compare it with.",
            none.uiState.value.problem
        )
    }

    @Test
    fun `its other files are counted and named`() {
        val others = { files: List<String> ->
            resources.getQuantityString(
                R.plurals.commands_changes_others,
                files.size,
                files.size,
                files.joinToString(", ")
            )
        }
        assertEquals("2 more files: a.md, b.md", others(listOf("a.md", "b.md")))
        assertEquals("1 more file: a.md", others(listOf("a.md")))
    }

    @Test
    fun `the button is named after the site`() {
        val title = { url: String -> resources.getString(siteTitle(url)) }
        assertEquals("Open on GitHub", title("https://github.com/acme/skills"))
        assertEquals("Open on GitLab", title("https://gitlab.com/acme/skills"))
        assertEquals("Open repository", title("https://code.acme.dev/skills"))
    }

    private fun show(state: SkillChangesUiState) = compose.setContent {
        LpmTheme { SkillChangesContent(state) }
    }

    @Test
    fun `the page shows the lines that change and what else differs`() {
        show(
            SkillChangesUiState(
                SkillChanges(
                    diff = "@@ -1,1 +1,2 @@\n-Old.\n+New.\n+More.\n",
                    others = listOf("references/sites.md"),
                    url = "https://github.com/acme/skills"
                )
            )
        )
        compose.waitUntil(5_000) {
            compose.onAllNodesWithText("+2").fetchSemanticsNodes().isNotEmpty()
        }
        compose.onNodeWithText("SKILL.md").assertExists()
        compose.onNodeWithText("New.", substring = true).assertExists()
        compose.onNodeWithText("1 more file: references/sites.md").assertExists()
        compose.onNodeWithText("Open on GitHub").assertExists()
        compose.onNodeWithText("Its instructions stay the same.").assertDoesNotExist()
    }

    @Test
    fun `it says when the instructions stay the same and why a source couldn't be read`() {
        var state by mutableStateOf(SkillChangesUiState())
        compose.setContent { LpmTheme { SkillChangesContent(state) } }
        compose.onNodeWithText("Reading the new version…").assertExists()
        state = SkillChangesUiState(SkillChanges(diff = ""))
        compose.onNodeWithText("Its instructions stay the same.").assertExists()
        state = SkillChangesUiState(SkillChanges(diff = null, problem = "Couldn't reach it."))
        compose.onNodeWithText("Couldn't reach it.").assertExists()
        compose.onNodeWithText("Its instructions stay the same.").assertDoesNotExist()
    }
}
