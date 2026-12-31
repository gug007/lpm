package cx.lpm.mobile.feature.projects

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import cx.lpm.mobile.core.data.link.ConnectionIssue
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.feature.projects.newtab.ActionInputsSlot
import cx.lpm.mobile.feature.projects.remove.ReviewChangesSlot

/**
 * The parts of the projects screens other features own. The app fills each in as
 * its feature is ported; until then they stay empty.
 */
@Immutable
class ProjectsSlots(
    /** The rows over the projects in two panes: Automations and To-dos (`:app`). */
    val leadingRows: @Composable () -> Unit = {},
    /** The card over the projects while the live Mac is low on disk space (`:feature:mac`). */
    val diskLow: @Composable () -> Unit = {},
    /**
     * The bar over a list for a connection problem this phone can fix, about the
     * screen's own session (`:feature:connection`).
     */
    val connectionStatusBar: @Composable (session: SessionKey) -> Unit = {},
    /** The card an empty projects list shows instead when the Mac can't be reached. */
    val issueCard: @Composable (ConnectionIssue) -> Unit = {},
    /** The USAGE section under the projects list (`:feature:usage`). */
    val usage: @Composable () -> Unit = {},
    /** The USAGE section under a project's tabs and services. */
    val projectUsage: @Composable (session: SessionKey, project: String) -> Unit = { _, _ -> },
    /** A project's To-dos section under its tabs (`:feature:todos`). */
    val projectTodos: @Composable (session: SessionKey, project: String) -> Unit = { _, _ -> },
    /** Undo for a to-do just deleted from [projectTodos]. */
    val projectTodosUndo: @Composable (session: SessionKey, project: String) -> Unit = { _, _ -> },
    /** A project's "Background runs" section (`:feature:actions`). */
    val backgroundRuns: @Composable (session: SessionKey, project: String) -> Unit = { _, _ -> },
    /**
     * Runs what the ⚡ sheet picks, on the screen under it: the action's inputs, its
     * confirmation, a background run's output (`:feature:actions`).
     * `onSpawnedTerminal` opens a terminal the run starts.
     */
    val actionRunner: @Composable (
        session: SessionKey,
        project: String,
        onSpawnedTerminal: (TerminalInfo) -> Unit
    ) -> Unit = { _, _, _ -> },
    /** The inputs a New Tab sheet's agent action asks for before it runs (`:feature:actions`). */
    val actionInputs: ActionInputsSlot = { _, _, _ -> },
    /** "Claude Account ▸" in a project's menu, when the Mac has accounts (`:feature:claudeaccount`). */
    val claudeAccountMenu: @Composable ColumnScope.(session: SessionKey, project: Project) -> Unit =
        { _, _ -> },
    /** "Codex Account ▸" beside it (`:feature:claudeaccount`). */
    val codexAccountMenu: @Composable ColumnScope.(session: SessionKey, project: Project) -> Unit =
        { _, _ -> },
    /**
     * "Claude Account ▸" in a Claude tab's long press, to continue its conversation on
     * another account (`:feature:claudeaccount`); `working` while its turn runs.
     */
    val tabClaudeAccountMenu: @Composable ColumnScope.(
        session: SessionKey,
        terminal: TerminalInfo,
        agent: AgentState?
    ) -> Unit = { _, _, _ -> },
    /**
     * Beside a project's menu: asks before accounts the Claude Account menu adds to a
     * list take turns, since picking one closes the menu.
     */
    val claudeConsentPrompt: @Composable (session: SessionKey, project: String) -> Unit =
        { _, _ -> },
    /** "Check for lpm Updates…" in the projects "…" menu (`:feature:mac`, as the rows below). */
    val macUpdateMenuItem: @Composable ColumnScope.() -> Unit = {},
    /** "Pair Directly with …" rows at the end of the projects "…" menu. */
    val pairDirectlyMenuItems: @Composable ColumnScope.() -> Unit = {},
    /** Machines still being added through the live Mac, in the Mac switcher. */
    val pendingMachines: @Composable ColumnScope.() -> Unit = {},
    /** Keep Awake in the Mac switcher (`:feature:mac`). */
    val keepAwakeMenu: @Composable ColumnScope.() -> Unit = {},
    /** The cup beside the live Mac's name while it is kept awake (`:feature:mac`). */
    val keepAwakeIndicator: @Composable () -> Unit = {},
    /** Lock or Sleep in the Mac switcher (`:feature:mac`). */
    val powerMenu: @Composable ColumnScope.() -> Unit = {},
    /**
     * The moon beside the live Mac's name while it sleeps once its agents finish, and
     * the question Sleep Now asks first (`:feature:mac`).
     */
    val powerIndicator: @Composable () -> Unit = {},
    /** "Stop Agent Sign-ins…" in the Mac switcher (`:feature:mac`). */
    val signInStopMenu: @Composable ColumnScope.() -> Unit = {},
    /**
     * The question Stop Agent Sign-ins asks first, beside the live Mac's name
     * (`:feature:mac`).
     */
    val signInStopConfirm: @Composable () -> Unit = {},
    /** "Terminal Settings": the phone's terminal font and theme (`:feature:terminal`). */
    val terminalSettingsSheet: @Composable (onDismiss: () -> Unit) -> Unit = {},
    /** The bar along the bottom of the projects list (the lpm update bar, `:feature:mac`). */
    val bottomBar: @Composable () -> Unit = {},
    /**
     * Reads a reply aloud from its Listen button, `sourceId` telling the reader which;
     * `title` and `subtitle` are what the lock screen shows (`:feature:speech`).
     */
    val messageReading: (
        @Composable (
            sourceId: String,
            title: String,
            subtitle: String,
            markdown: String,
            session: SessionKey
        ) -> MessageReading
    )? = null,
    /** The reader's mini player at a reply's foot while it speaks, its band on `background`. */
    val speechBar: @Composable (background: Color) -> Unit = {},
    /** Review Changes over the question before a copy goes (`:feature:git`). */
    val reviewChanges: ReviewChangesSlot = { _, _, _, _ -> }
)
