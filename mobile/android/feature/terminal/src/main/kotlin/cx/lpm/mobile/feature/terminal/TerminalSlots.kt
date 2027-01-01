package cx.lpm.mobile.feature.terminal

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.designsystem.component.ReadingFollow
import cx.lpm.mobile.core.model.ChatAgentChoices
import cx.lpm.mobile.core.model.DuplicateRun
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.TerminalOutputChoices
import cx.lpm.mobile.core.model.TerminalViewChoice
import cx.lpm.mobile.core.ui.media.VideoPlayback
import java.time.Instant

/**
 * What other features draw on the terminal screen, wired by the app (features
 * don't depend on each other). A missing sheet leaves its menu item out.
 */
class TerminalSlots(
    /**
     * The project's ⚡ actions and "…" menu at the bar's trailing edge, its Rename naming
     * `terminal`. `view` is what an agent tab shows, null when there's only its
     * terminal. `agent` is the mode and model its chat's agent is in, each null while the
     * chat doesn't show or the Mac can't tell. `output` finds in the terminal and copies from it.
     * `onUndoTurns` lists the agent's turns to undo, null where a chat offers it.
     * `onSpawnedTerminal` opens a terminal an action started, claimed for this phone.
     */
    val projectMenu: @Composable RowScope.(
        project: Project,
        terminal: TerminalInfo,
        session: SessionKey,
        view: TerminalViewChoice?,
        agent: ChatAgentChoices,
        output: TerminalOutputChoices,
        onUndoTurns: (() -> Unit)?,
        onSpawnedTerminal: (TerminalInfo) -> Unit
    ) -> Unit = { _, _, _, _, _, _, _, _ -> },
    /**
     * The Mac's Claude accounts a tab can continue its conversation on, for the limit
     * bar's Other account menu; picking one moves the tab.
     */
    val tabAccountChoices: (
        @Composable ColumnScope.(session: SessionKey, term: TerminalInfo) -> Unit
    )? = null,
    /** The connection banner over the terminal while the session's link isn't ready. */
    val connectionBanner: @Composable (session: SessionKey, lastSeen: Instant?) -> Unit =
        { _, _ -> },
    /** The composer's session-memory picker; `onInvocation` parks its pick in the field. */
    val memorySheet: (
        @Composable (
            project: String,
            cli: String,
            onInvocation: (String) -> Unit,
            onDismiss: () -> Unit
        ) -> Unit
    )? = null,
    /** The project's to-dos over the screen, where words of its chat were just kept. */
    val todosSheet: (
        @Composable (project: String, session: SessionKey, onDismiss: () -> Unit) -> Unit
    )? = null,
    /**
     * The duplicate options for "Run in duplicates", seeded with what it runs;
     * `onDuplicated` runs the prompt here too, as edited there and with its files.
     */
    val duplicateSheet: (
        @Composable (
            project: Project,
            run: DuplicateRun,
            onDuplicated: (body: String) -> Unit,
            onDismiss: () -> Unit
        ) -> Unit
    )? = null,
    /**
     * Reads a conversation's reply aloud from its own button, `sourceId` telling the
     * reader which; `title` and `subtitle` are what the lock screen shows.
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
    /**
     * A video on the Mac by its path, fetched and played; `playback` follows it, and
     * `still` shows until it's here.
     */
    val videoPlayer: (
        @Composable (
            session: SessionKey,
            project: String,
            path: String,
            playback: VideoPlayback,
            modifier: Modifier,
            still: @Composable () -> Unit
        ) -> Unit
    )? = null,
    /** The reader's mini player at the conversation's foot while it speaks, its band on `background`. */
    val speechBar: @Composable (background: Color) -> Unit = {},
    /** Whether the reader left what's read aloud, and the drag that leaves it; null where the app doesn't read. */
    val readingFollow: @Composable () -> ReadingFollow? = { null }
)
