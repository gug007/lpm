package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CopyScript
import cx.lpm.mobile.core.model.CopyScripts
import cx.lpm.mobile.core.model.CopyScriptsDraft
import cx.lpm.mobile.core.model.Project
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class CopyScriptsSectionTest {
    @get:Rule
    val compose = createComposeRule()

    private var allowed = 0
    private var typed = CopyScriptsDraft()

    private fun show(scripts: CopyScripts?, extra: String = "") {
        val json = """{"name": "web", "label": "Web"$extra}"""
        val project = Project.parse(Json.parseToJsonElement(json).jsonObject)
        compose.setContent {
            var draft by remember { mutableStateOf(CopyScriptsDraft()) }
            typed = draft
            LpmTheme {
                Column {
                    CopyScriptsSection(
                        project = project,
                        originalLabel = "Web",
                        scripts = scripts,
                        draft = draft,
                        onDraft = { draft = it },
                        actions = CopyScriptsActions(allow = { allowed++ })
                    )
                }
            }
        }
    }

    @Test
    fun itStaysClosedUntilAdvancedIsOpened() {
        show(CopyScripts(setup = CopyScript("npm ci")))
        compose.onNodeWithText("Setup script").assertIsDisplayed()
        compose.onNodeWithText("npm ci").assertDoesNotExist()
        compose.onNodeWithText("Advanced").performClick()
        compose.onNodeWithText("npm ci").assertIsDisplayed()
        compose.onNodeWithContentDescription("Cleanup script").performTextInput("make drop")
        compose.runOnIdle { assertEquals(CopyScriptsDraft(cleanup = "make drop"), typed) }
    }

    @Test
    fun aReposScriptsAskFirst() {
        val repo = CopyScript("npm ci", repo = "npm ci", held = true)
        show(CopyScripts(setup = repo))
        compose.onNodeWithText("The repo's scripts need your OK").assertIsDisplayed()
        compose.onNodeWithText("Advanced").performClick()
        compose.onNodeWithText("From .lpm.yml").assertIsDisplayed()
        compose.onNodeWithText("Allow").performClick()
        assertEquals(1, allowed)
    }

    @Test
    fun anSshProjectHasNone() {
        show(CopyScripts(), extra = """, "isRemote": true""")
        compose.onNodeWithText("Advanced").assertDoesNotExist()
    }
}
