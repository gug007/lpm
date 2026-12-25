package cx.lpm.mobile.feature.memory

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo

/** The part of the Memory screens another feature owns; the app fills it in. */
@Immutable
class MemorySlots(
    /**
     * Continue in … under a session (`:feature:projects`): a new tab whose agent is told
     * `prompt`'s words for its id. `onSpawnedTerminal` opens the tab.
     */
    val continueBar: @Composable (
        session: SessionKey,
        project: String,
        enabled: Boolean,
        prompt: (agent: String) -> String,
        onSpawnedTerminal: (TerminalInfo) -> Unit
    ) -> Unit = { _, _, _, _, _ -> }
)
