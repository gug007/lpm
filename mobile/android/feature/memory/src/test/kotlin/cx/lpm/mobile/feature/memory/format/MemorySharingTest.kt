package cx.lpm.mobile.feature.memory.format

import androidx.compose.ui.test.junit4.v2.createComposeRule
import cx.lpm.mobile.core.model.Project
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The words iOS's MemorySharingTests has. */
@RunWith(RobolectricTestRunner::class)
class MemorySharingTest {
    @get:Rule
    val compose = createComposeRule()

    private fun project(name: String, of: String = "", label: String = name) = Project.parse(
        Json.parseToJsonElement("""{"name":"$name","parentName":"$of","label":"$label"}""")
            .jsonObject
    )

    private fun copies(total: Int): List<Project> =
        listOf(project("saas-app")) + (1..total).map { project("saas-app-$it", of = "saas-app") }

    @Test
    fun `a project without copies shares it with nobody`() {
        val projects = listOf(project("saas-app"), project("api"), project("api-1", of = "api"))
        assertNull(memorySharing("saas-app", projects))
    }

    @Test
    fun `who else loses it is named as on the desktop`() {
        val named = copies(1) + project("saas-app-x", of = "saas-app", label = "try-css-vars")
        val cases = listOf(
            memorySharing("saas-app-1", named),
            memorySharing("saas-app-1", copies(1)),
            memorySharing("saas-app-1", copies(5)),
            memorySharing("saas-app", copies(3)),
            null
        )
        var said = emptyList<String>()
        compose.setContent { said = cases.map { withSharing("Gone.", it) } }
        compose.runOnIdle {
            assertEquals(
                listOf(
                    "Gone.\n\nsaas-app and try-css-vars share this memory, " +
                        "so it goes from them too.",
                    "Gone.\n\nsaas-app shares this memory, so it goes from there too.",
                    "Gone.\n\nsaas-app and its 4 other copies share this memory, " +
                        "so it goes from them too.",
                    "Gone.\n\nsaas-app's 3 copies share this memory, so it goes from them too.",
                    "Gone."
                ),
                said
            )
        }
    }
}
