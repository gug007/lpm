package cx.lpm.mobile.feature.automations

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.designsystem.component.BlockReading
import cx.lpm.mobile.core.designsystem.component.ReadingFollow
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.feature.automations.conversation.ReplyBar

/** The reply box under a run's conversation (iOS `TerminalComposer` without terminal tools). */
@Immutable
data class FollowupComposer(
    val session: SessionKey,
    /** The composer's own id (`automation:<project>:<job>:<run>`), so a draft outlives the page. */
    val composerId: String,
    val project: String,
    /** The automation's name, what the composer files a saved draft under. */
    val label: String,
    val disabled: Boolean,
    val placeholder: String,
    val onSend: (String) -> Unit
)

/** One message the reader can read aloud. */
@Immutable
data class ReadAloudRequest(
    /** Tells the reader whether the voice playing now is this message's. */
    val sourceId: String,
    val title: String,
    val subtitle: String,
    val markdown: String,
    /** Whose Mac renders the audio when the Mac engine reads. */
    val session: SessionKey = SessionKey.Live
)

/**
 * The parts of the automations screens other features own. The app fills each in as
 * its feature is ported; the composer falls back to a plain reply field until then.
 */
@Immutable
class AutomationsSlots(
    /** The reply box under a prompt automation's run (`:feature:composer`). */
    val followupComposer: @Composable (FollowupComposer) -> Unit = { ReplyBar(it) },
    /** "Read aloud" beside a message's copy button, the "Reading" pill while it reads (`:feature:speech`). */
    val readAloudButton: @Composable (ReadAloudRequest) -> Unit = {},
    /** The reader's mini player at the conversation's foot while it speaks (`:feature:speech`). */
    val speechBar: @Composable () -> Unit = {},
    /**
     * A message (by its read-aloud source id) being read: the block spoken, for its
     * highlight, kept in view, and a tap on its words reading on from there.
     */
    val blockReading: @Composable (sourceId: String) -> BlockReading? = { null },
    /** Whether the reader left what's read aloud, and the drag that leaves it. */
    val readingFollow: @Composable () -> ReadingFollow? = { null },
    /**
     * "Remove this copy?" with the work only it holds, as the projects list asks it
     * (`:feature:projects`).
     */
    val removeCopyQuestion: @Composable (
        session: SessionKey,
        copy: String,
        onDismiss: () -> Unit
    ) -> Unit = { _, _, _ -> },
    /**
     * The CI sheet's Fix with … rows (`:feature:projects`), under a failed command's output:
     * each opens a new tab whose agent's first prompt is `prompt`'s, saying `detail` under a
     * row when it's the only one. `onSpawnedTerminal` opens the tab.
     */
    val fixRows: @Composable (
        session: SessionKey,
        project: String,
        detail: Int,
        prompt: () -> String?,
        onSpawnedTerminal: (TerminalInfo) -> Unit
    ) -> Unit = { _, _, _, _, _ -> }
)
