package cx.lpm.mobile

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.navigation.Navigator
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.core.navigation.TodosKey
import cx.lpm.mobile.feature.actions.editor.ActionEditorSheet
import cx.lpm.mobile.feature.actions.run.ActionInputsSheet
import cx.lpm.mobile.feature.actions.run.ActionRunHost
import cx.lpm.mobile.feature.actions.run.BackgroundRunsSection
import cx.lpm.mobile.feature.automations.AutomationsSlots
import cx.lpm.mobile.feature.claudeaccount.ClaudeAccountMenuRoute
import cx.lpm.mobile.feature.claudeaccount.ClaudeConsentPromptRoute
import cx.lpm.mobile.feature.claudeaccount.CodexAccountMenuRoute
import cx.lpm.mobile.feature.claudeaccount.TabClaudeAccountChoicesRoute
import cx.lpm.mobile.feature.claudeaccount.TabClaudeAccountMenuRoute
import cx.lpm.mobile.feature.config.ConfigSlots
import cx.lpm.mobile.feature.connection.ConnectionStatusBarRoute
import cx.lpm.mobile.feature.connection.IssueCardRoute
import cx.lpm.mobile.feature.connection.TailnetSettingsPage
import cx.lpm.mobile.feature.connection.TerminalConnectionBannerRoute
import cx.lpm.mobile.feature.files.preview.MacVideo
import cx.lpm.mobile.feature.git.GitSlots
import cx.lpm.mobile.feature.git.review.GitReviewSheet
import cx.lpm.mobile.feature.mac.disk.DiskLowCardRoute
import cx.lpm.mobile.feature.mac.keepawake.KeepAwakeIndicatorRoute
import cx.lpm.mobile.feature.mac.keepawake.KeepAwakeMenuRoute
import cx.lpm.mobile.feature.mac.machines.PairDirectlyRoute
import cx.lpm.mobile.feature.mac.machines.PendingMachinesRoute
import cx.lpm.mobile.feature.mac.power.PowerIndicatorRoute
import cx.lpm.mobile.feature.mac.power.PowerMenuRoute
import cx.lpm.mobile.feature.mac.signin.SignInStopConfirmRoute
import cx.lpm.mobile.feature.mac.signin.SignInStopMenuRoute
import cx.lpm.mobile.feature.mac.update.MacUpdateBarRoute
import cx.lpm.mobile.feature.mac.update.MacUpdateMenuItemRoute
import cx.lpm.mobile.feature.mac.update.liveMacVersion
import cx.lpm.mobile.feature.memory.MemorySlots
import cx.lpm.mobile.feature.memory.composer.ComposerMemorySheet
import cx.lpm.mobile.feature.pairing.IssueCardSlot
import cx.lpm.mobile.feature.projects.ProjectsSlots
import cx.lpm.mobile.feature.projects.ci.AgentFixRows
import cx.lpm.mobile.feature.projects.ci.GitChecksSheetHost
import cx.lpm.mobile.feature.projects.ci.GitCreatedMergeSections
import cx.lpm.mobile.feature.projects.ci.MemoryContinueBar
import cx.lpm.mobile.feature.projects.duplicate.DuplicateProjectSheet
import cx.lpm.mobile.feature.projects.menu.ProjectMenuToolbar
import cx.lpm.mobile.feature.projects.remove.RemoveCopiesQuestion
import cx.lpm.mobile.feature.projects.remove.ReviewChangesSlot
import cx.lpm.mobile.feature.projects.services.ServiceEditorSheet
import cx.lpm.mobile.feature.settings.SettingsPage
import cx.lpm.mobile.feature.settings.SettingsSlots
import cx.lpm.mobile.feature.speech.R as SpeechR
import cx.lpm.mobile.feature.speech.settings.SpeechSettings
import cx.lpm.mobile.feature.speech.ui.ReadAloudButton
import cx.lpm.mobile.feature.speech.ui.SpeechBarRoute
import cx.lpm.mobile.feature.speech.ui.rememberBlockReading
import cx.lpm.mobile.feature.speech.ui.rememberMessageReading
import cx.lpm.mobile.feature.speech.ui.rememberReadingFollow
import cx.lpm.mobile.feature.terminal.R as TerminalR
import cx.lpm.mobile.feature.terminal.TerminalSlots
import cx.lpm.mobile.feature.terminal.composer.ComposerTarget
import cx.lpm.mobile.feature.terminal.composer.FollowupComposer
import cx.lpm.mobile.feature.terminal.keys.KeyBarEditor
import cx.lpm.mobile.feature.terminal.settings.TerminalSettingsControls
import cx.lpm.mobile.feature.terminal.settings.TerminalSettingsSheet
import cx.lpm.mobile.feature.todos.ProjectTodosSection
import cx.lpm.mobile.feature.todos.ProjectTodosSheet
import cx.lpm.mobile.feature.todos.ProjectTodosUndo
import cx.lpm.mobile.feature.usage.rows.UsageRowsRoute

// Features never depend on each other: each exposes slots, and the app fills them
// with the other features' UI here.

/** The connection feature's issue card, on the pairing screens. */
internal val pairingIssueCard: IssueCardSlot = { issue, handle ->
    IssueCardRoute(issue, handle = handle)
}

internal fun projectsSlots(navigator: Navigator, session: MacSession) = ProjectsSlots(
    leadingRows = { HomeSidebarRows(session, navigator) },
    diskLow = { DiskLowCardRoute() },
    connectionStatusBar = { session -> ConnectionStatusBarRoute(session = session) },
    issueCard = { issue -> IssueCardRoute(issue) },
    usage = { UsageRowsRoute(onNavigate = navigator::navigate) },
    projectUsage = { session, project ->
        UsageRowsRoute(onNavigate = navigator::navigate, session = session, project = project)
    },
    projectTodos = { session, project ->
        ProjectTodosSection(
            session = session,
            project = project,
            onOpenTab = { tabProject, tab ->
                navigator.navigate(TerminalKey(tabProject, tab, session))
            },
            onOpenFile = { path ->
                navigator.navigate(FilePreviewKey("", listOf(path), session = session))
            },
            onOpenChanges = { ran -> navigator.navigate(GitReviewKey(ran, session)) },
            onSeeAll = { navigator.navigate(TodosKey(session, project)) }
        )
    },
    projectTodosUndo = { session, project -> ProjectTodosUndo(session, project) },
    backgroundRuns = { session, project ->
        BackgroundRunsSection(session, project, onOpenFile = navigator::navigate)
    },
    actionRunner = { session, project, onSpawned ->
        ActionRunHost(
            project = project,
            session = session,
            onSpawnedTerminal = onSpawned,
            onOpenFile = navigator::navigate,
            fixRows = { fixSession, fixProject, detail, prompt, onFixed ->
                AgentFixRows(
                    session = fixSession,
                    project = fixProject,
                    detail = detail,
                    prompt = prompt,
                    onStart = {},
                    onSpawnedTerminal = onFixed,
                    actionInputs = { action, onSubmit, onDismiss ->
                        ActionInputsSheet(action, onSubmit, onDismiss)
                    }
                )
            }
        )
    },
    actionInputs = { action, onSubmit, onDismiss ->
        ActionInputsSheet(action, onSubmit, onDismiss)
    },
    claudeAccountMenu = { session, project -> ClaudeAccountMenuRoute(session, project.name) },
    codexAccountMenu = { session, project -> CodexAccountMenuRoute(session, project.name) },
    tabClaudeAccountMenu = { session, term, agent ->
        TabClaudeAccountMenuRoute(session, term, agent)
    },
    claudeConsentPrompt = { session, project -> ClaudeConsentPromptRoute(session, project) },
    macUpdateMenuItem = { MacUpdateMenuItemRoute() },
    pairDirectlyMenuItems = { PairDirectlyRoute() },
    pendingMachines = { PendingMachinesRoute() },
    keepAwakeMenu = { KeepAwakeMenuRoute() },
    keepAwakeIndicator = { KeepAwakeIndicatorRoute() },
    powerMenu = { PowerMenuRoute() },
    powerIndicator = { PowerIndicatorRoute() },
    signInStopMenu = { SignInStopMenuRoute() },
    signInStopConfirm = { SignInStopConfirmRoute() },
    terminalSettingsSheet = { onDismiss -> TerminalSettingsSheet(onDismiss) },
    bottomBar = { MacUpdateBarRoute() },
    messageReading = { sourceId, title, subtitle, markdown, session ->
        rememberMessageReading(sourceId, title, subtitle, markdown, session)
    },
    speechBar = { background -> SpeechBarRoute(background = background) },
    reviewChanges = reviewChanges(navigator)
)

/** What a review opens takes the place of the review and the question under it. */
private fun reviewChanges(navigator: Navigator): ReviewChangesSlot =
    { session, project, onDismiss, onLeave ->
        GitReviewSheet(
            session = session,
            project = project,
            onNavigate = {
                onLeave()
                navigator.navigate(it)
            },
            onDismiss = onDismiss,
            slots = gitSlots
        )
    }

internal fun terminalSlots(navigator: Navigator, projects: ProjectsSlots) = TerminalSlots(
    projectMenu = { project, terminal, session, view, agent, output, onUndoTurns, onSpawned ->
        ProjectMenuToolbar(
            project = project.name,
            session = session,
            onNavigate = navigator::navigate,
            terminal = terminal,
            view = view,
            mode = agent.mode,
            model = agent.model,
            onFind = output.onFind,
            lastOutput = output.last,
            onUndoTurns = onUndoTurns,
            onSpawnedTerminal = onSpawned,
            slots = projects
        )
    },
    tabAccountChoices = { session, term -> TabClaudeAccountChoicesRoute(session, term) },
    connectionBanner = { session, lastSeen ->
        TerminalConnectionBannerRoute(session = session, lastSeen = lastSeen)
    },
    memorySheet = { project, cli, onInvocation, onDismiss ->
        ComposerMemorySheet(
            project = project,
            cli = cli,
            onInvocation = onInvocation,
            onDismiss = onDismiss
        )
    },
    todosSheet = projectTodosSheet(navigator),
    duplicateSheet = { project, run, onDuplicated, onDismiss ->
        DuplicateProjectSheet(
            project = project,
            onDismiss = onDismiss,
            run = run,
            onDuplicate = onDuplicated
        )
    },
    messageReading = { sourceId, title, subtitle, markdown, session ->
        rememberMessageReading(sourceId, title, subtitle, markdown, session)
    },
    videoPlayer = { session, project, path, playback, modifier, still ->
        MacVideo(session, project, path, playback, modifier, still = still)
    },
    speechBar = { background -> SpeechBarRoute(background = background) },
    readingFollow = { rememberReadingFollow() }
)

internal fun automationsSlots(navigator: Navigator) = AutomationsSlots(
    readAloudButton = { message ->
        ReadAloudButton(
            sourceId = message.sourceId,
            title = message.title,
            subtitle = message.subtitle,
            markdown = message.markdown,
            session = message.session
        )
    },
    speechBar = { SpeechBarRoute() },
    blockReading = { sourceId -> rememberBlockReading(sourceId) },
    readingFollow = { rememberReadingFollow() },
    removeCopyQuestion = { session, copy, onDismiss ->
        RemoveCopiesQuestion(
            session = session,
            copies = listOf(copy),
            onDismiss = onDismiss,
            reviewChanges = reviewChanges(navigator)
        )
    },
    fixRows = { session, project, detail, prompt, onSpawned ->
        AgentFixRows(
            session = session,
            project = project,
            detail = detail,
            prompt = prompt,
            onStart = {},
            onSpawnedTerminal = onSpawned,
            actionInputs = { action, onSubmit, onDismiss ->
                ActionInputsSheet(action, onSubmit, onDismiss)
            },
            showsAlerts = true
        )
    },
    followupComposer = { reply ->
        FollowupComposer(
            target = ComposerTarget(reply.composerId, reply.project, reply.label, reply.session),
            disabled = reply.disabled,
            placeholder = reply.placeholder,
            onSend = reply.onSend,
            onPreviewFile = { path ->
                navigator.navigate(
                    FilePreviewKey(reply.project, listOf(path), session = reply.session)
                )
            }
        )
    }
)

internal val settingsSlots = SettingsSlots(
    tailscalePage = { onBack -> TailnetSettingsPage(onBack = onBack) },
    terminalControls = { TerminalSettingsControls() },
    keysPage = { onBack ->
        SettingsPage(stringResource(TerminalR.string.keys_title), onBack) { KeyBarEditor() }
    },
    readAloudPage = { onBack ->
        SettingsPage(stringResource(SpeechR.string.speech_title), onBack) { SpeechSettings() }
    },
    macVersion = { liveMacVersion() }
)

internal val gitSlots = GitSlots(
    fixRows = { session, project, detail, prompt, onStart, onSpawned ->
        AgentFixRows(
            session = session,
            project = project,
            detail = detail,
            prompt = prompt,
            onStart = onStart,
            onSpawnedTerminal = onSpawned,
            actionInputs = { action, onSubmit, onDismiss ->
                ActionInputsSheet(action, onSubmit, onDismiss)
            }
        )
    },
    createdMerge = { session, project, url, offersSwitch, onSpawned ->
        GitCreatedMergeSections(
            session = session,
            project = project,
            url = url,
            onSpawnedTerminal = onSpawned,
            actionInputs = { action, onSubmit, onDismiss ->
                ActionInputsSheet(action, onSubmit, onDismiss)
            },
            offersSwitch = offersSwitch
        )
    },
    checks = { session, project, onSpawned, onDismissChecks ->
        GitChecksSheetHost(
            project = project,
            session = session,
            onSpawnedTerminal = onSpawned,
            actionInputs = { action, onSubmit, onDismiss ->
                ActionInputsSheet(action, onSubmit, onDismiss)
            },
            onDismiss = onDismissChecks
        )
    }
)

internal val memorySlots = MemorySlots(
    continueBar = { session, project, enabled, prompt, onSpawned ->
        MemoryContinueBar(
            session = session,
            project = project,
            enabled = enabled,
            prompt = prompt,
            onSpawnedTerminal = onSpawned,
            actionInputs = { action, onSubmit, onDismiss ->
                ActionInputsSheet(action, onSubmit, onDismiss)
            }
        )
    }
)

internal val configSlots = ConfigSlots(
    serviceEditor = { project, key, session, onDismiss ->
        ServiceEditorSheet(project, key, session, onDismiss)
    },
    actionEditor = { project, key, session, onDismiss ->
        ActionEditorSheet(project, key, session, onDismiss)
    }
)

/** A project's to-dos over the screen that opens them. */
internal fun projectTodosSheet(
    navigator: Navigator
): @Composable (project: String, session: SessionKey, onDismiss: () -> Unit) -> Unit =
    { project, session, onDismiss ->
        ProjectTodosSheet(
            project = project,
            session = session,
            onOpenTab = { tabProject, terminal ->
                navigator.navigate(TerminalKey(tabProject, terminal, session))
            },
            onOpenFile = { path ->
                navigator.navigate(FilePreviewKey("", listOf(path), session = session))
            },
            onOpenChanges = { ran -> navigator.navigate(GitReviewKey(ran, session)) },
            onDismiss = onDismiss
        )
    }
