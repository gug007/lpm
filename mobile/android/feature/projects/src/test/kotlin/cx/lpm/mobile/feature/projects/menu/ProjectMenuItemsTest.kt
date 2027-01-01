package cx.lpm.mobile.feature.projects.menu

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AutoPullMode
import cx.lpm.mobile.core.model.ChatModel
import cx.lpm.mobile.core.model.ChatModelChoice
import cx.lpm.mobile.core.model.ChatModelOption
import cx.lpm.mobile.core.model.GitAutoKind
import cx.lpm.mobile.core.model.LastOutputChoice
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.TerminalViewChoice
import cx.lpm.mobile.core.model.TerminalViewMode
import cx.lpm.mobile.core.model.WorkState
import cx.lpm.mobile.core.model.WorkStatusInput
import cx.lpm.mobile.core.model.builtInWorkStatuses
import cx.lpm.mobile.feature.projects.project
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ProjectMenuItemsTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val storefront = project("storefront", running = true)

    private fun show(state: ProjectMenuUiState) = compose.setContent {
        LpmTheme {
            Box {
                ContextMenu(expanded = true, onDismissRequest = {}) {
                    ProjectMenuItems(
                        state = state,
                        project = storefront,
                        actions = ProjectMenuActions(
                            stop = { events += "stop" },
                            reviewChanges = { events += "review" },
                            pickStatus = { events += "status ${it?.label}" },
                            git = GitMenuActions(
                                pull = { events += "pull" },
                                setAutoPull = { events += "autoPull $it" }
                            )
                        )
                    )
                }
            }
        }
    }

    @Test
    fun theMenuReadsLikeIos() {
        show(ProjectMenuUiState(changedCount = 4, unreadAutomations = 1))
        listOf(
            "Stop", "Review Changes", "4 changed files", "Git", "Memory", "Notes", "Automations",
            "1 with new runs", "Status", "Rename…", "Configure…", "Terminal Settings"
        )
            .forEach { compose.onNodeWithText(it).assertExists() }
        compose.onNodeWithText("Review Changes").performClick()
        assertEquals(listOf("review"), events)
    }

    private fun showAccounts(project: Project) = compose.setContent {
        LpmTheme {
            Box {
                ContextMenu(expanded = true, onDismissRequest = {}) {
                    ProjectMenuItems(
                        state = ProjectMenuUiState(),
                        project = project,
                        actions = ProjectMenuActions(
                            claudeAccount = { ContextMenuItem("Claude Account", onClick = {}) },
                            codexAccount = { ContextMenuItem("Codex Account", onClick = {}) }
                        )
                    )
                }
            }
        }
    }

    private fun top(text: String) = compose.onNodeWithText(text).getUnclippedBoundsInRoot().top

    @Test
    fun duplicateSitsBetweenAboutAndConfigureUnlessTheProjectMakesNoCopies() {
        var duplicate by mutableStateOf<(() -> Unit)?>({ events += "duplicate" })
        compose.setContent {
            LpmTheme {
                Box {
                    ContextMenu(expanded = true, onDismissRequest = {}) {
                        ProjectMenuItems(
                            state = ProjectMenuUiState(),
                            project = storefront,
                            actions = ProjectMenuActions(about = {}, duplicate = duplicate)
                        )
                    }
                }
            }
        }
        assertTrue(top("About…") < top("Duplicate…"))
        assertTrue(top("Duplicate…") < top("Configure…"))
        compose.onNodeWithText("Duplicate…").performScrollTo().performClick()
        assertEquals(listOf("duplicate"), events)
        duplicate = null
        compose.onNodeWithText("Duplicate…").assertDoesNotExist()
    }

    @Test
    fun aChatsModelSwitchesFromItsSubmenu() {
        val running = ChatModel(
            cli = "codex",
            model = "sol",
            effort = "high",
            label = "GPT-6.1 Sol",
            effortLabel = "High",
            models = listOf(ChatModelOption("sol", "GPT-6.1 Sol")),
            more = listOf(ChatModelOption("astra", "GPT-6 Astra")),
            efforts = listOf(ChatModelOption("low", "Low"), ChatModelOption("high", "High"))
        )
        var choice by mutableStateOf(running to true)
        compose.setContent {
            LpmTheme {
                Box {
                    ContextMenu(expanded = true, onDismissRequest = {}) {
                        ProjectMenuItems(
                            state = ProjectMenuUiState(),
                            project = storefront,
                            actions = ProjectMenuActions(
                                model = ChatModelChoice(
                                    choice.first,
                                    switching = false,
                                    enabled = choice.second,
                                    onPickModel = { events += "model $it" },
                                    onPickLevel = { events += "level $it" }
                                )
                            )
                        )
                    }
                }
            }
        }
        compose.onNodeWithText("GPT-6.1 Sol · High").assertIsEnabled()
        choice = ChatModel("claude") to false
        compose.onNodeWithText("Not reported yet").assertIsNotEnabled()
        choice = running to true
        compose.onNodeWithText("GPT-6.1 Sol · High").performClick()
        compose.onNodeWithText("Codex saves this as your default for new sessions too.")
            .assertExists()
        compose.onNodeWithText("Low").performScrollTo().performClick()
        assertEquals(listOf("level low"), events)
    }

    @Test
    fun codexAccountFollowsClaudeAccount() {
        showAccounts(storefront)
        assertTrue(top("Automations") < top("Claude Account"))
        assertTrue(top("Claude Account") < top("Codex Account"))
        assertTrue(top("Codex Account") < top("Status"))
    }

    @Test
    fun anSshProjectHasNoAccountsHere() {
        showAccounts(project("far", remote = true))
        compose.onNodeWithText("Claude Account").assertDoesNotExist()
        compose.onNodeWithText("Codex Account").assertDoesNotExist()
    }

    private fun showRunning(armed: Boolean) = compose.setContent {
        LpmTheme {
            Box {
                ContextMenu(expanded = true, onDismissRequest = {}) {
                    ProjectMenuItems(
                        state = ProjectMenuUiState(),
                        project = storefront,
                        actions = ProjectMenuActions(
                            tellWhen = TellWhenChoice("npm test", armed) { events += "tell" }
                        )
                    )
                }
            }
        }
    }

    @Test
    fun aRunningCommandOffersToTellWhenItFinishes() {
        showRunning(armed = false)
        compose.onNodeWithText("npm test").assertExists()
        compose.onNodeWithText("Tell Me When It Finishes").performClick()
        assertEquals(listOf("tell"), events)
    }

    @Test
    fun nothingRunningOffersNothingToTell() {
        show(ProjectMenuUiState())
        compose.onNodeWithText("Tell Me When It Finishes").assertDoesNotExist()
    }

    @Test
    fun anAgentsTabLeadsWithItsView() {
        compose.setContent {
            LpmTheme {
                Box {
                    ContextMenu(expanded = true, onDismissRequest = {}) {
                        ProjectMenuItems(
                            state = ProjectMenuUiState(),
                            project = storefront,
                            actions = ProjectMenuActions(
                                view = TerminalViewChoice(TerminalViewMode.Terminal) {
                                    events += it.id
                                }
                            )
                        )
                    }
                }
            }
        }
        compose.onNodeWithText("View").assertExists()
        compose.onNodeWithText("Terminal").assertExists()
        compose.onNodeWithText("Appearance").assertDoesNotExist()
        compose.onNodeWithText("Chat View").assertDoesNotExist()
        compose.onNodeWithText("Chat").performClick()
        assertEquals(listOf("conversation"), events)
    }

    @Test
    fun aConversationPicksHowMuchWorkItShows() {
        compose.setContent {
            LpmTheme {
                Box {
                    ContextMenu(expanded = true, onDismissRequest = {}) {
                        ProjectMenuItems(
                            state = ProjectMenuUiState(),
                            project = storefront,
                            actions = ProjectMenuActions(
                                view = TerminalViewChoice(
                                    TerminalViewMode.Conversation,
                                    onPickView = { events += it.rawValue }
                                ) {}
                            )
                        )
                    }
                }
            }
        }
        compose.onNodeWithText("Appearance").assertDoesNotExist()
        compose.onNodeWithText("Normal").assertExists()
        compose.onNodeWithText("Chat View").performClick()
        compose.onNodeWithText("Focus").performClick()
        assertEquals(listOf("focus"), events)
    }

    @Test
    fun aTabWithoutAConversationHasNoView() {
        show(ProjectMenuUiState())
        compose.onNodeWithText("View").assertDoesNotExist()
        compose.onNodeWithText("Chat").assertDoesNotExist()
    }

    @Test
    fun aPausedAgentsTabMarksItFinishedAfterFind() {
        compose.setContent {
            LpmTheme {
                Box {
                    ContextMenu(expanded = true, onDismissRequest = {}) {
                        ProjectMenuItems(
                            state = ProjectMenuUiState(),
                            project = storefront,
                            actions = ProjectMenuActions(
                                find = { events += "find" },
                                lastOutput = LastOutputChoice("git status") { events += "copy" },
                                finishPaused = { events += "finish" }
                            )
                        )
                    }
                }
            }
        }
        compose.onNodeWithText("Find in Terminal").assertExists()
        compose.onNodeWithText("Copy Last Output").assertExists()
        compose.onNodeWithText("git status").assertExists()
        compose.onNodeWithText("Mark as finished").performClick()
        assertEquals(listOf("finish"), events)
    }

    @Test
    fun aFinishedAgentsTabMarksItReadOrUnread() {
        var read by mutableStateOf(false)
        compose.setContent {
            LpmTheme {
                Box {
                    ContextMenu(expanded = true, onDismissRequest = {}) {
                        ProjectMenuItems(
                            state = ProjectMenuUiState(),
                            project = storefront,
                            actions = ProjectMenuActions(
                                markRead = { events += "read" }.takeIf { !read },
                                markUnread = { events += "unread" }.takeIf { read }
                            )
                        )
                    }
                }
            }
        }
        compose.onNodeWithText("Mark as Unread").assertDoesNotExist()
        compose.onNodeWithText("Mark as Read").performClick()
        read = true
        compose.onNodeWithText("Mark as Read").assertDoesNotExist()
        compose.onNodeWithText("Mark as Unread").performClick()
        assertEquals(listOf("read", "unread"), events)
    }

    @Test
    fun withoutAPausedAgentThereIsNothingToMarkFinished() {
        show(ProjectMenuUiState())
        compose.onNodeWithText("Mark as finished").assertDoesNotExist()
    }

    @Test
    fun filesAndResumeFollowReviewChangesWhenTheMacOffersThem() {
        compose.setContent {
            LpmTheme {
                Box {
                    ContextMenu(expanded = true, onDismissRequest = {}) {
                        ProjectMenuItems(
                            state = ProjectMenuUiState(),
                            project = storefront,
                            actions = ProjectMenuActions(
                                files = { events += "files" },
                                resumeSession = { events += "resume" }
                            )
                        )
                    }
                }
            }
        }
        compose.onNodeWithText("Files").performClick()
        compose.onNodeWithText("Resume Session…").performClick()
        assertEquals(listOf("files", "resume"), events)
    }

    @Test
    fun filesAndResumeHideWithoutTheirFlags() {
        show(ProjectMenuUiState())
        compose.onNodeWithText("Files").assertDoesNotExist()
        compose.onNodeWithText("Resume Session…").assertDoesNotExist()
    }

    @Test
    fun statusPicksFromTheMacsOrder() {
        show(ProjectMenuUiState(statusChoices = builtInWorkStatuses))
        compose.onNodeWithText("Status").performScrollTo().performClick()
        compose.onNodeWithText("⏳  In progress").assertExists()
        compose.onNodeWithText("⛔  Blocked").performScrollTo().performClick()
        assertEquals(listOf("status Blocked"), events)
    }

    @Test
    fun gitOpsWaitWhileInFlight() {
        show(ProjectMenuUiState(pulling = true, changedCount = 0))
        compose.onNodeWithText("Git").performClick()
        compose.onNode(hasText("Pull") and hasClickAction()).assertIsNotEnabled()
        compose.onNode(hasText("Discard All Changes…") and hasClickAction())
            .performScrollTo()
            .assertIsNotEnabled()
    }

    @Test
    fun pullAndPushSayHowManyCommits() {
        show(ProjectMenuUiState(ahead = 2, behind = 3))
        compose.onNodeWithText("Git").performClick()
        compose.onNodeWithText("Pull 3").assertExists()
        compose.onNodeWithText("Push 2").assertExists()
    }

    @Test
    fun aRunningAutoCommitReopensFromAnyAiItem() {
        show(ProjectMenuUiState(changedCount = 0, ghCli = true, autoRunning = GitAutoKind.Commit))
        compose.onNodeWithText("Git").performClick()
        compose.onNode(hasText("Running… tap to view") and hasClickAction())
            .performScrollTo()
            .assertIsEnabled()
        compose.onNode(hasText("AI writes the message, commits, and pushes") and hasClickAction())
            .assertIsEnabled()
    }

    @Test
    fun withNothingRunningTheCommitItemsNeedChanges() {
        show(ProjectMenuUiState(changedCount = 0, ghCli = true))
        compose.onNodeWithText("Git").performClick()
        compose.onNode(hasText("AI writes the message, then commits") and hasClickAction())
            .performScrollTo()
            .assertIsNotEnabled()
        compose.onNode(
            hasText("AI names the branch, commits, pushes, and opens the PR") and hasClickAction()
        )
            .assertIsEnabled()
    }

    @Test
    fun autoPullShowsItsTitleAloneAndChecksTheChoiceInEffect() {
        show(ProjectMenuUiState(autoPullMode = AutoPullMode.All, changedCount = 0))
        compose.onNodeWithText("Git").performClick()
        compose.onNode(hasText("Auto Pull") and hasText("Default (On)")).assertDoesNotExist()
        compose.onNodeWithText("Auto Pull").performClick()
        compose.onNode(hasText("Default (On)") and hasContentDescription("selected"))
            .assertExists()
        compose.onNodeWithText("Off").performClick()
        assertEquals(listOf("autoPull false"), events)
    }

    @Test
    fun autoPullIsDimmedWhileTheMacHasItOff() {
        show(ProjectMenuUiState(autoPullMode = AutoPullMode.Off, changedCount = 0))
        compose.onNodeWithText("Git").performClick()
        compose.onNode(hasText("Auto Pull") and hasClickAction()).assertIsNotEnabled()
    }

    @Test
    fun aBlockedNoteIsSavedWithTheStatus() {
        var saved: WorkStatusInput? = null
        val blocked = builtInWorkStatuses.single { it.input.state == WorkState.Blocked }
        compose.setContent {
            LpmTheme {
                WorkStatusNotePrompt(storefront, blocked, onSave = { saved = it }, onDismiss = {})
            }
        }
        compose.onNodeWithText(
            "What is blocking storefront? It shows under the name in the projects list."
        )
            .assertExists()
        compose.onNodeWithText("Waiting on…").performTextInput("API keys")
        compose.onNodeWithText("Save").performClick()
        assertEquals(WorkStatusInput(WorkState.Blocked, note = "API keys"), saved)
    }

    @Test
    fun onceEverythingEndedItOffersToRestart() {
        val ended = Project.parse(
            Json.parseToJsonElement(
                """{"name":"shop","running":true,"services":[{"name":"web","exited":true}]}"""
            ) as JsonObject
        )
        compose.setContent {
            LpmTheme {
                Box {
                    ContextMenu(expanded = true, onDismissRequest = {}) {
                        ProjectMenuItems(
                            state = ProjectMenuUiState(),
                            project = ended,
                            actions = ProjectMenuActions(restart = { events += "restart" })
                        )
                    }
                }
            }
        }
        compose.onNodeWithText("Stop").assertExists()
        compose.onNodeWithText("Restart").performClick()
        assertEquals(listOf("restart"), events)
    }
}
