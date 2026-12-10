package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.foundation.layout.Column
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Project
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class CopyPortsRowTest {
    @get:Rule
    val compose = createComposeRule()

    private fun project(json: String) = Project.parse(Json.parseToJsonElement(json).jsonObject)

    private fun web(extra: String = "") = project(
        """{"name": "web", "label": "Web"$extra, "allServices": [
             {"name": "next", "cmd": "next dev -p 3000", "port": 3000},
             {"name": "api", "cmd": "node api.js", "port": 3001},
             {"name": "worker", "cmd": "node worker.js", "port": 0}]}"""
    )

    private fun show(
        project: Project,
        projects: List<Project>,
        count: Int = 1
    ): MutableList<Boolean> {
        val flips = mutableListOf<Boolean>()
        compose.setContent {
            LpmTheme {
                Column { CopyPortsRow(project, projects, count, onChange = { flips += it }) }
            }
        }
        return flips
    }

    @Test
    fun offSaysTheCopiesShareThePortsAndFlipsOn() {
        val web = web()
        val flips = show(web, listOf(web))
        compose.onNodeWithText("Copies use Web's ports, so only one can run at a time.")
            .assertIsDisplayed()
        compose.onNodeWithText("Give each copy its own ports").performClick()
        assertEquals(listOf(true), flips)
    }

    @Test
    fun onShowsWhereEachPortLandsInTheCopiesAboutToBeMade() {
        val web = web(""", "copyPorts": 100""")
        val copy =
            project(
                """{"name": "web-2", "parentName": "web", "copyPorts": 100, "portOffset": 100}"""
            )
        show(copy, listOf(web, copy), count = 4)
        compose.onNodeWithText(
            "Every port moves up 100 for each copy, so they run side by side. Applies to all of Web's copies."
        ).assertIsDisplayed()
        compose.onNodeWithText(
            "next  3000 → 3200 · 3300 · 3400…  uses 3000 itself"
        ).assertIsDisplayed()
        compose.onNodeWithText("api   3001 → 3201 · 3301 · 3401…").assertIsDisplayed()
        compose.onNodeWithText("Each service gets \$PORT, and \$LPM_PORT_<SERVICE> for the others.")
            .assertIsDisplayed()
    }

    @Test
    fun anSshProjectHasNoSwitch() {
        val remote = web(""", "isRemote": true""")
        show(remote, listOf(remote))
        compose.onNodeWithText("Give each copy its own ports").assertDoesNotExist()
    }
}
