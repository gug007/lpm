package cx.lpm.mobile.feature.actions.popup

import androidx.compose.runtime.Composable
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo

/**
 * The CI sheet's Fix with … rows (`:feature:projects`) on a mini app: each opens a new
 * tab whose agent's first prompt is `prompt`'s, saying `detail` under a row when it's the
 * only one.
 */
typealias AppFixRowsSlot = @Composable (
    session: SessionKey,
    project: String,
    detail: Int,
    prompt: () -> String?,
    onSpawnedTerminal: (TerminalInfo) -> Unit
) -> Unit
