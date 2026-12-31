package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import cx.lpm.mobile.core.data.prefs.ProjectNotifyLevel
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AppTip
import cx.lpm.mobile.core.model.AutomationAtWork
import cx.lpm.mobile.core.model.ProjectFolder
import cx.lpm.mobile.feature.projects.project
import cx.lpm.mobile.feature.projects.talk.TalkButton
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ProjectsScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val folder =
        ProjectFolder("g1", "Client Work", collapsed = false, members = listOf("blog"))

    private val state = ProjectsUiState(
        demoMode = true,
        rows = listOf(
            entry("storefront"),
            ProjectsListRow.FolderEntry(folder, count = 1, expanded = true),
            entry("blog", indented = true, folderId = "g1")
        ),
        listIsEmpty = false,
        loaded = true,
        folders = listOf(folder)
    )

    private fun entry(name: String, indented: Boolean = false, folderId: String? = null) =
        ProjectsListRow.ProjectEntry(
            project = project(name, running = name == "storefront"),
            indented = indented,
            pending = false,
            stale = false,
            queued = emptyList(),
            agents = emptyList(),
            folderId = folderId
        )

    private fun show(
        state: ProjectsUiState = this.state,
        unreadReplies: Int = 0,
        talkButton: (@Composable () -> Unit)? = null
    ) = compose.setContent {
        LpmTheme {
            ProjectsScreen(
                state = state,
                refreshing = false,
                onRefresh = {},
                onExitDemo = { events += "exit" },
                menuActions = ProjectsMenuActions(
                    settings = { events += "settings" },
                    newFolder = { events += "new folder" },
                    messages = { events += "messages" },
                    addProject = { events += "add project" }
                ),
                rowActions = ProjectRowActions(
                    open = { events += "open ${it.name}" },
                    duplicate = { events += "duplicate ${it.name}" },
                    move = { p, f -> events += "move ${p.name} to $f" },
                    setPinned = { p, on -> events += "pin ${p.name} $on" },
                    setNotifyLevel = { p, level -> events += "hear ${p.name} $level" },
                    openAutomation = { events += "open ${it.jobId}" },
                    stopAutomation = { events += "stop ${it.jobId}" }
                ),
                folderActions = FolderActions(
                    toggle = { f, open -> events += "toggle ${f.name} $open" }
                ),
                onCloseTip = { events += "close ${it.name}" },
                talkButton = talkButton,
                unreadReplies = unreadReplies
            )
        }
    }

    @Test
    fun tappingAProjectOpensItAndAFolderShutsIt() {
        show()
        compose.onNodeWithText("storefront").performClick()
        compose.onNodeWithText("Client Work").performClick()
        assertEquals(listOf("open storefront", "toggle Client Work true"), events)
    }

    @Test
    fun theMoreMenuCountsMessagesAndLeadsOn() {
        show(unreadReplies = 2)
        compose.onNodeWithContentDescription("More — unread messages").performClick()
        compose.onNodeWithText("Messages (2)").performClick()
        compose.onNodeWithContentDescription("More — unread messages").performClick()
        compose.onNodeWithText("New Folder…").performScrollTo().performClick()
        assertEquals(listOf("messages", "new folder"), events)
    }

    @Test
    fun theMoreMenuIsPlainWithNothingUnreadAndLeavesTheTabsToTheBar() {
        show()
        compose.onNodeWithContentDescription("More").performClick()
        compose.onNodeWithText("Messages").assertExists()
        compose.onNodeWithText("Automations").assertDoesNotExist()
        compose.onNodeWithText("To-dos").assertDoesNotExist()
    }

    @Test
    fun aLongPressOffersTheRowsMenu() {
        show()
        compose.onNodeWithText("blog").performTouchInput { longClick() }
        compose.onNodeWithText("Status").assertExists()
        compose.onNodeWithText("Move to folder").performClick()
        compose.onNodeWithText("No folder").performClick()
        compose.onNodeWithText("blog").performTouchInput { longClick() }
        compose.onNodeWithText("Duplicate").performClick()
        assertEquals(listOf("move blog to null", "duplicate blog"), events)
    }

    @Test
    fun aRowSetsHowMuchOfItsProjectIsHeardAndACopyFollowsItsOriginal() {
        val blog = ProjectsListRow.ProjectEntry(
            project("blog"),
            indented = false,
            pending = false,
            stale = false,
            queued = emptyList(),
            agents = emptyList(),
            folderId = null,
            notify = ProjectNotifyLevel.Waiting
        )
        val copy = blog.copy(project = project("blog-2", parent = "blog"), notify = null)
        show(ProjectsUiState(rows = listOf(blog, copy), listIsEmpty = false, loaded = true))
        compose.onNodeWithText("blog").performTouchInput { longClick() }
        compose.onNodeWithText("Notifications").performClick()
        compose.onNodeWithText("Only when it needs me").assertExists()
        compose.onNodeWithContentDescription("selected", useUnmergedTree = true).assertExists()
        compose.onNodeWithText("Off").performClick()
        assertEquals(listOf("hear blog Off"), events)
        compose.onNodeWithText("blog-2").performTouchInput { longClick() }
        compose.onNodeWithText("Duplicate").assertExists()
        compose.onNodeWithText("Notifications").assertDoesNotExist()
    }

    @Test
    fun anAutomationAtWorkSitsUnderItsProject() {
        val nightly = AutomationAtWork(
            jobId = "nightly",
            name = "Nightly tests",
            project = "storefront",
            needsYou = false,
            since = System.currentTimeMillis() / 1_000,
            running = true,
            stopping = false
        )
        val asking = nightly.copy(jobId = "ask", name = "Notes", needsYou = true, running = false)
        show(state.copy(rows = listOf(entry("blog").copy(automations = listOf(asking, nightly)))))
        val waiting = "Notes, automation, Waiting for your answer"
        compose.onNodeWithContentDescription(waiting).performClick()
        compose.onNodeWithContentDescription(waiting).performTouchInput { longClick() }
        compose.onNodeWithText("Stop").assertDoesNotExist()
        compose.onNodeWithText("Open").performClick()
        compose.onNodeWithContentDescription("Nightly tests, automation, Running")
            .performTouchInput { longClick() }
        compose.onNodeWithText("Stop").performClick()
        assertEquals(listOf("open ask", "open ask", "stop nightly"), events)
    }

    @Test
    fun theDemoBannerLeadsOut() {
        show()
        compose.onNodeWithText("Demo — sample projects").assertExists()
        compose.onNodeWithText("Exit").performClick()
        assertEquals(listOf("exit"), events)
    }

    @Test
    fun anEmptyLoadedListSaysSo() {
        show(ProjectsUiState(loaded = true, listIsEmpty = true))
        compose.onNodeWithText("No projects yet").assertExists()
        compose.onNodeWithText("Add Project").performClick()
        assertEquals(listOf("add project"), events)
    }

    @Test
    fun theStaleListNamesTheComputerItWaitsFor() {
        show(state.copy(listAge = Instant.EPOCH))
        compose.onNodeWithText(
            "Projects open read-only until your Mac is back. " +
                "Start and Stop wait for it, for up to 2 minutes."
        ).assertExists()
    }

    @Test
    fun pinnedProjectsShowAboveTheListWithTheirMenu() {
        val pinned = entry("blog", folderId = "g1").copy(pinned = true, pinLink = true)
        show(
            state.copy(
                pinned = listOf(pinned),
                rows = state.rows.map {
                    if (it is ProjectsListRow.ProjectEntry) {
                        it.copy(
                            pinned =
                                it.project.name == "blog"
                        )
                    } else {
                        it
                    }
                }
            )
        )
        compose.onNodeWithText("Pinned").assertExists()
        compose.onNodeWithText("Projects").assertExists()
        compose.onAllNodesWithText("blog")[0].performTouchInput { longClick() }
        compose.onNodeWithText("Unpin").performClick()
        compose.onNodeWithText("storefront").performTouchInput { longClick() }
        compose.onNodeWithText("Pin to top").performClick()
        assertEquals(listOf("pin blog false", "pin storefront true"), events)
    }

    @Test
    fun theTalkButtonTakesARequest() {
        show(talkButton = { TalkButton(onClick = { events += "talk" }) })
        compose.onNodeWithContentDescription("Talk").performClick()
        assertEquals(listOf("talk"), events)
    }

    @Test
    fun aTipShowsAtTheTopUntilItsClosed() {
        show(state.copy(tip = AppTip.ProjectMenu))
        compose.onNodeWithText("Hold a project for more").assertExists()
        compose.onNodeWithContentDescription("Close tip").performClick()
        assertEquals(listOf("close ProjectMenu"), events)
    }
}
