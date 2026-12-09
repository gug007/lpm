package cx.lpm.mobile.feature.mac.signin

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.LpmConfirmationDialog
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.feature.mac.R

/** Stop Agent Sign-ins in the Mac menu, for the live Mac. */
@Composable
fun SignInStopMenuRoute() {
    val viewModel = signInViewModel(SessionKey.Live)
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    if (!state.signin.canStop) return
    SignInStopMenuItem(stopping = state.signin.stopping, onStop = viewModel::askToStop)
}

/**
 * "Stop Agent Sign-ins…" in the Mac menu, for when something looks wrong: the Mac
 * closes every agent browser, signs every project out of all sites and puts every
 * Always login back on Ask. It asks first (iOS `SignInStopMenuItem`).
 */
@Composable
fun SignInStopMenuItem(stopping: Boolean, onStop: () -> Unit) {
    ContextMenuItem(
        title = stringResource(R.string.signin_stop_menu),
        onClick = onStop,
        icon = painterResource(DesignR.drawable.ic_back_hand),
        destructive = true,
        enabled = !stopping
    )
}

/**
 * The question Stop Agent Sign-ins asks first, and the tap once the Mac stopped them:
 * the menu closes as it's picked, so they live beside the live Mac's name.
 */
@Composable
fun SignInStopConfirmRoute() {
    val viewModel = signInViewModel(SessionKey.Live)
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    HapticEffect(state.signin.feedback)
    if (state.signin.confirmingStop) {
        SignInStopConfirmation(
            macName = state.macName,
            onStop = viewModel::stopEverything,
            onDismiss = viewModel::cancelStop
        )
    }
}

@Composable
private fun SignInStopConfirmation(macName: String, onStop: () -> Unit, onDismiss: () -> Unit) {
    LpmConfirmationDialog(
        title = stringResource(R.string.signin_stop_confirm_title, macName),
        message = stringResource(R.string.signin_stop_confirm_message),
        buttons = listOf(
            AlertButton(
                stringResource(R.string.signin_stop_confirm),
                AlertRole.Destructive,
                onClick = onStop
            ),
            AlertButton(stringResource(R.string.signin_stop_cancel), AlertRole.Cancel)
        ),
        onDismissRequest = onDismiss
    )
}
