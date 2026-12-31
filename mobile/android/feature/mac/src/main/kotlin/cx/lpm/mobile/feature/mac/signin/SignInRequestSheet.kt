package cx.lpm.mobile.feature.mac.signin

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.SecondaryButton
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.SignInRequest
import cx.lpm.mobile.feature.mac.R
import cx.lpm.mobile.feature.mac.RequestSheetHeader
import cx.lpm.mobile.feature.mac.data.SignInAnswer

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
            asked = request,
            projectLabel = state.projectLabel.ifEmpty { request.project },
            macName = state.macLabel,
            waiting = state.signin.waiting,
            busy = state.signin.answering == request.id,
            error = state.signin.error,
            onAnswer = { on, answer -> viewModel.answer(on, answer) },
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
    asked: SignInRequest,
    projectLabel: String,
    macName: String,
    waiting: Int,
    busy: Boolean,
    error: String?,
    /** The request, on the account picked here, and the answer to it. */
    onAnswer: (SignInRequest, SignInAnswer) -> Unit,
    onDismiss: () -> Unit
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    val sheet = rememberModalSheetState(medium = true)
    var always by rememberSaveable { mutableStateOf(false) }
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    var password by remember { mutableStateOf("") }
    val request = asked.withAccount(picked)
    val send = { decision: String -> onAnswer(request, SignInAnswer(decision)) }
    val savePassword = {
        if (password.isNotEmpty() && !busy) {
            onAnswer(request, SignInAnswer("password", login = picked, password = password))
            password = ""
        }
    }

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

        request.types && request.signInThere -> stringResource(
            R.string.signin_note_fillable_there,
            request.machine,
            request.waiter
        )

        request.types && request.elsewhere -> stringResource(
            R.string.signin_note_fillable_server,
            request.machine,
            request.waiter
        )

        request.types -> stringResource(R.string.signin_note_fillable, request.waiter)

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
            RequestSheetHeader(DesignR.drawable.ic_passkey, request.title, subtitle)

            if (request.asking) SignInReasonBox(request)

            if (request.asking && request.note.isNotEmpty()) {
                SignInWarning(request.note)
            }

            val login = request.login
            val choosing = request.asking && request.accounts.size > 1
            if (login != null && (request.types || choosing)) {
                SignInLoginBox(
                    login = login,
                    accounts = request.accounts,
                    project = projectLabel,
                    macName = macName,
                    busy = busy,
                    onPick = {
                        picked = it
                        always = false
                        password = ""
                    },
                    always = always,
                    onAlways = { always = it },
                    password = password,
                    onPassword = { password = it },
                    onSubmit = savePassword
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

                "code" -> key(request.refusedCodes) {
                    SignInCodeEntry(
                        request = request,
                        macName = macName,
                        busy = busy,
                        send = { code -> onAnswer(request, SignInAnswer("code", code = code)) },
                        signInOnMac = if (request.elsewhere) null else ({ send("self") })
                    )
                }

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

            val answers = request.asking || request.signingIn || request.approving
            if (answers || request.canCancel) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (request.needsPassword) {
                        ProminentButton(
                            text = stringResource(R.string.signin_save_and_try_again),
                            onClick = savePassword,
                            busy = busy,
                            enabled = !busy && password.isNotEmpty()
                        )
                    }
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
                            onClick = {
                                onAnswer(request, SignInAnswer("allow", always, login = picked))
                            },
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
                    if (request.signingIn || (!request.elsewhere && !request.filling)) {
                        if (request.types || request.approving) {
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
                    if (request.asking) {
                        SignInDenyRow(
                            site = request.site,
                            canNever = request.canNever,
                            busy = busy,
                            onDeny = { send("deny") },
                            onNever = { send("never") }
                        )
                    } else {
                        SecondaryButton(
                            text = stringResource(R.string.signin_cancel),
                            onClick = { send("cancel") },
                            enabled = !busy,
                            contentColor = colors.red,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }
    }
}
