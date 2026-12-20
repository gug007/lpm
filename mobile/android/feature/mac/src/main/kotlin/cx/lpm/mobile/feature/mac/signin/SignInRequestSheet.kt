package cx.lpm.mobile.feature.mac.signin

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.LpmSwitch
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.SecondaryButton
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.SignInLogin
import cx.lpm.mobile.core.model.SignInRequest
import cx.lpm.mobile.feature.mac.R

/**
 * The session's oldest waiting `lpm signin` request over whatever is open (iOS
 * `SignInSheets`). Swiping it away leaves it waiting on the Mac. The sheet stays open as
 * the Mac's list moves the request on.
 */
@Composable
fun SignInSheetRoute(session: SessionKey = SessionKey.Live) {
    val viewModel = signInViewModel(session)
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val request = state.signin.shown ?: return
    key(request.id) {
        SignInRequestSheet(
            request = request,
            projectLabel = state.projectLabel.ifEmpty { request.project },
            macName = state.macLabel,
            waiting = state.signin.waiting,
            busy = state.signin.answering == request.id,
            error = state.signin.error,
            onAnswer = { decision, always, code ->
                viewModel.answer(request, decision, always, code)
            },
            onDismiss = { viewModel.setAside(request) }
        )
    }
}

/**
 * An agent's `lpm signin`, as the Mac's card shows it: which site, for which agent and
 * why. With a saved login the person approves and the Mac types it in; otherwise they
 * sign in themselves on the Mac, where the project's agents browse, then say Done here
 * or there. The agent only hears the outcome (iOS `SignInRequestSheet`).
 */
@Composable
internal fun SignInRequestSheet(
    request: SignInRequest,
    projectLabel: String,
    macName: String,
    waiting: Int,
    busy: Boolean,
    error: String?,
    onAnswer: (decision: String, always: Boolean, code: String?) -> Unit,
    onDismiss: () -> Unit
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    val sheet = rememberModalSheetState(medium = true)
    var always by rememberSaveable { mutableStateOf(false) }
    val send = { decision: String -> onAnswer(decision, always, null) }

    val host = if (request.elsewhere) request.machine else macName
    val place = if (request.project.isEmpty()) {
        host
    } else {
        stringResource(R.string.signin_place, projectLabel, host)
    }
    val line = stringResource(
        R.string.signin_line,
        place,
        stringResource(
            if (request.inMyChrome) R.string.signin_your_chrome else R.string.signin_agent_browser
        )
    )
    val subtitle = if (waiting > 0) {
        pluralStringResource(R.plurals.signin_more_waiting, waiting, line, waiting)
    } else {
        line
    }
    val note = when {
        request.signingIn -> stringResource(
            R.string.signin_note_signing_in,
            request.site,
            request.place,
            host,
            request.waiter
        )

        request.fillable && request.signInThere -> stringResource(
            R.string.signin_note_fillable_there,
            request.machine,
            request.waiter
        )

        request.fillable && request.elsewhere -> stringResource(
            R.string.signin_note_fillable_server,
            request.machine,
            request.waiter
        )

        request.fillable -> stringResource(R.string.signin_note_fillable, request.waiter)

        request.signInThere -> stringResource(
            R.string.signin_note_self_there,
            request.machine,
            request.waiter
        )

        request.elsewhere -> stringResource(R.string.signin_note_server_no_login, request.waiter)

        else -> stringResource(R.string.signin_note_asking, request.place, macName, request.waiter)
    }

    ModalSheet(onDismissRequest = onDismiss, state = sheet, fullHeight = false, plain = true) {
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            request.track?.let { SignInStageTrack(it) }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(
                    Modifier
                        .size(40.dp)
                        .background(colors.secondarySystemBackground, RoundedCornerShape(10.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        painterResource(DesignR.drawable.ic_passkey),
                        contentDescription = null,
                        tint = colors.label,
                        modifier = Modifier.size(22.dp)
                    )
                }
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(request.title, style = type.headline, color = colors.label)
                    Text(subtitle, style = type.subheadline, color = colors.secondaryLabel)
                }
            }

            if (request.asking && request.reason.isNotEmpty()) {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .background(colors.secondarySystemBackground, RoundedCornerShape(12.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        stringResource(R.string.signin_reason_quote, request.reason),
                        style = type.body,
                        color = colors.label
                    )
                    Text(
                        stringResource(R.string.signin_reason_by, request.who),
                        style = type.footnote,
                        color = colors.secondaryLabel
                    )
                }
            }

            if (request.asking && request.note.isNotEmpty()) {
                Warning(request.note, colors.orange)
            }

            val login = request.login
            if (request.fillable && login != null) {
                LoginBox(
                    login = login,
                    project = projectLabel,
                    macName = macName,
                    always = always,
                    onAlways = { always = it },
                    busy = busy
                )
            }

            when (request.stage) {
                "filling" -> Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    ActivityIndicator()
                    Text(
                        stringResource(R.string.signin_filling, request.waiter),
                        style = type.footnote,
                        color = colors.secondaryLabel
                    )
                }

                "code" -> SignInCodeEntry(
                    request = request,
                    macName = macName,
                    busy = busy,
                    send = { code -> onAnswer("code", false, code) },
                    signInOnMac = if (request.elsewhere) null else ({ send("self") })
                )

                "approving" -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ActivityIndicator()
                    Text(
                        stringResource(R.string.signin_approving, request.site, request.waiter),
                        style = type.footnote,
                        color = colors.secondaryLabel
                    )
                }

                else -> Text(note, style = type.footnote, color = colors.secondaryLabel)
            }

            error?.let { Text(it, style = type.footnote, color = colors.red) }

            if (request.asking || request.signingIn || request.approving) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (request.fillable) {
                        val screenLock = request.login?.faceId == true
                        ProminentButton(
                            text = stringResource(
                                if (screenLock) {
                                    R.string.signin_approve_screen_lock
                                } else {
                                    R.string.signin_approve
                                }
                            ),
                            onClick = { send("allow") },
                            icon = painterResource(
                                if (screenLock) {
                                    DesignR.drawable.ic_lock
                                } else {
                                    DesignR.drawable.ic_check
                                }
                            ),
                            busy = busy,
                            enabled = !busy
                        )
                    }
                    val main = if (request.signingIn) {
                        stringResource(R.string.signin_done)
                    } else {
                        stringResource(R.string.signin_sign_in_on, macName)
                    }
                    val onMain = { send(if (request.signingIn) "done" else "self") }
                    if (request.signingIn || !request.elsewhere) {
                        if (request.fillable || request.approving) {
                            SecondaryButton(
                                text = main,
                                onClick = onMain,
                                enabled = !busy,
                                modifier = Modifier.fillMaxWidth()
                            )
                        } else {
                            ProminentButton(
                                text = main,
                                onClick = onMain,
                                busy = busy,
                                enabled = !busy
                            )
                        }
                    }
                    val cancels = request.signingIn || request.approving
                    SecondaryButton(
                        text = stringResource(
                            if (cancels) R.string.signin_cancel else R.string.signin_deny
                        ),
                        onClick = { send(if (cancels) "cancel" else "deny") },
                        enabled = !busy,
                        contentColor = colors.red,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }
    }
}

/** The saved login the Mac would type in, and Always for the project (iOS `loginBox`). */
@Composable
private fun LoginBox(
    login: SignInLogin,
    project: String,
    macName: String,
    always: Boolean,
    onAlways: (Boolean) -> Unit,
    busy: Boolean
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    Column(
        Modifier
            .fillMaxWidth()
            .background(colors.secondarySystemBackground, RoundedCornerShape(12.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painterResource(DesignR.drawable.ic_key),
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(22.dp)
            )
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(login.username, style = type.body, color = colors.label, maxLines = 1)
                Text(login.source(macName), style = type.footnote, color = colors.secondaryLabel)
            }
            if (login.sensitive) {
                Text(
                    stringResource(R.string.signin_sensitive_chip),
                    style = type.caption1.copy(fontWeight = FontWeight.Medium),
                    color = colors.orange,
                    modifier = Modifier
                        .background(colors.orange.copy(alpha = 0.14f), CircleShape)
                        .padding(horizontal = 8.dp, vertical = 2.dp)
                )
            }
        }
        if (!login.faceId && !login.shared) {
            val label = stringResource(R.string.signin_always_allow, project)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    label,
                    style = type.subheadline,
                    color = colors.label,
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(8.dp))
                LpmSwitch(
                    checked = always,
                    onCheckedChange = onAlways,
                    enabled = !busy,
                    contentDescription = label
                )
            }
            if (always && login.sensitive) {
                Warning(stringResource(R.string.signin_always_sensitive, project), colors.orange)
            }
        }
    }
}

/** iOS `Label(text, systemImage: "exclamationmark.triangle")` in footnote. */
@Composable
private fun Warning(text: String, color: Color) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Icon(
            painterResource(DesignR.drawable.ic_warning),
            contentDescription = null,
            tint = color,
            modifier = Modifier.padding(top = 1.dp).size(15.dp)
        )
        Text(text, style = LpmTheme.typography.footnote, color = color)
    }
}
