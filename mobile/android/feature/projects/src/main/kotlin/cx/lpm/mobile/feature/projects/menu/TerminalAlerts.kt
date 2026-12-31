package cx.lpm.mobile.feature.projects.menu

import androidx.compose.runtime.Composable
import cx.lpm.mobile.core.data.session.SessionAlerts
import cx.lpm.mobile.core.designsystem.component.LocalSidebarToggle
import cx.lpm.mobile.feature.projects.ui.SessionAlertsHost

/**
 * What the session raises while a terminal, or an automation's run, is the screen: what it
 * was told finished, and a request the machine refused. With the projects list beside it, the list says it.
 */
@Composable
internal fun TerminalAlerts(
    alerts: SessionAlerts.Alerts,
    onDismissError: () -> Unit,
    onDismissNotice: () -> Unit
) {
    if (LocalSidebarToggle.current?.hidden == false) return
    SessionAlertsHost(alerts, onDismissError, onDismissNotice)
}
