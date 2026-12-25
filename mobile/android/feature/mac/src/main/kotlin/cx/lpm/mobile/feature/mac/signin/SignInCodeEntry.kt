package cx.lpm.mobile.feature.mac.signin

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.SecondaryButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SignInRequest
import cx.lpm.mobile.feature.mac.R

/**
 * The code a site asks for while the Mac signs an agent in: typed here, it goes to the
 * Mac over the end-to-end connection, and nothing keeps it (iOS `SignInCodeEntry`).
 */
@Composable
internal fun SignInCodeEntry(
    request: SignInRequest,
    macName: String,
    busy: Boolean,
    send: (code: String) -> Unit,
    /** Null for a paired server's request: nobody can sign in on a server. */
    signInOnMac: (() -> Unit)?
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    var code by rememberSaveable { mutableStateOf("") }
    val focus = remember { FocusRequester() }
    val trimmed = code.trim()
    val refused = request.refusedCodes > 0 && request.note.isNotEmpty()
    val ready = trimmed.isNotEmpty() && !busy
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (refused) SignInWarning(request.note)
        Text(
            stringResource(R.string.signin_code_note, request.site, request.waiter, macName),
            style = type.footnote,
            color = colors.secondaryLabel
        )
        PlainTextField(
            value = code,
            onValueChange = { code = it },
            placeholder = stringResource(R.string.signin_code),
            textStyle = type.title3.copy(fontFamily = FontFamily.Monospace),
            keyboardOptions = KeyboardOptions(
                keyboardType = KeyboardType.Ascii,
                capitalization = KeyboardCapitalization.None,
                autoCorrectEnabled = false,
                imeAction = ImeAction.Send
            ),
            keyboardActions = KeyboardActions(onSend = { if (ready) send(trimmed) }),
            modifier = Modifier
                .fillMaxWidth()
                .focusRequester(focus)
                .semantics { contentType = ContentType.SmsOtpCode }
                .background(colors.secondarySystemBackground, RoundedCornerShape(10.dp))
                .then(
                    if (refused) {
                        Modifier.border(1.dp, colors.orange, RoundedCornerShape(10.dp))
                    } else {
                        Modifier
                    }
                )
                .padding(12.dp)
        )
        ProminentButton(
            text = stringResource(R.string.signin_send_to, macName),
            onClick = { send(trimmed) },
            enabled = ready
        )
        if (signInOnMac != null) {
            SecondaryButton(
                text = stringResource(R.string.signin_on_the_mac_instead),
                onClick = signInOnMac,
                enabled = !busy,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}
