package cx.lpm.mobile.feature.claudeaccount

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuSubmenu
import cx.lpm.mobile.core.model.CODEX_MAIN_LOGIN
import cx.lpm.mobile.core.model.SessionKey

/**
 * "Codex Account ▸" in a project's menu, while the Mac has a Codex account beyond the main
 * login.
 */
@Composable
fun ColumnScope.CodexAccountMenuRoute(
    session: SessionKey,
    project: String,
    viewModel: CodexAccountMenuViewModel =
        hiltViewModel<CodexAccountMenuViewModel, CodexAccountMenuViewModel.Factory>(
            key = "codex-account:$session:$project",
            creationCallback = { it.create(project, session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val haptics = LocalHapticFeedback.current
    CodexAccountMenu(
        state = state,
        onPick = {
            if (viewModel.pick(it)) haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
        }
    )
}

/**
 * Which login new Codex sessions in this project use, as on the desktop: its parent's (for
 * a copy), the main login, or an account added on the Mac, with each one's usage beside it.
 * [onPick] gets an account's id, "" for the main login, or null to follow the parent.
 */
@Composable
fun ColumnScope.CodexAccountMenu(state: CodexAccountMenuUiState, onPick: (String?) -> Unit) {
    val accounts = state.accounts ?: return
    val project = state.project ?: return
    if (!accounts.hasAdded) return
    val own = project.codexAccount
    val isCopy = project.isDuplicate
    ContextMenuSubmenu(
        title = stringResource(R.string.codexaccount_title),
        icon = painterResource(DesignR.drawable.ic_account_circle)
    ) {
        if (isCopy) {
            Choice(
                title = stringResource(R.string.claudeaccount_same_as_parent),
                subtitle = accounts.label(state.parentAccount.orEmpty()),
                on = own == null,
                onClick = { onPick(null) }
            )
            ContextMenuDivider()
        }
        accounts.accounts.forEach { a ->
            val id = if (a.id == CODEX_MAIN_LOGIN) "" else a.id
            AccountChoice(
                title = accounts.label(a.id),
                subtitle = accounts.detail(a, state.usage[a.id]),
                on = own == id || (own == null && !isCopy && id.isEmpty()),
                limit = state.limits[a.id],
                onClick = { onPick(id) }
            )
        }
        if (accounts.isRemoved(own)) {
            Choice(
                title = accounts.label(own.orEmpty()),
                subtitle = null,
                on = true,
                onClick = {}
            )
        }
    }
}
