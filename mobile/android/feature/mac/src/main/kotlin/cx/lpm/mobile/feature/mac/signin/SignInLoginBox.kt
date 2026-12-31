package cx.lpm.mobile.feature.mac.signin

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LpmSwitch
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SignInLogin
import cx.lpm.mobile.feature.mac.R

/**
 * The saved login the Mac would type in: its account, Always for the project, and a
 * field for a new password once the site refused the saved one (iOS `SignInLoginBox`).
 */
@Composable
internal fun SignInLoginBox(
    login: SignInLogin,
    accounts: List<SignInLogin>,
    project: String,
    macName: String,
    busy: Boolean,
    onPick: (String) -> Unit,
    always: Boolean,
    onAlways: (Boolean) -> Unit,
    password: String,
    onPassword: (String) -> Unit,
    onSubmit: () -> Unit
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
                SignInAccount(login, accounts, project, busy, onPick)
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
        if (login.wrongPassword) {
            PlainTextField(
                value = password,
                onValueChange = onPassword,
                placeholder = stringResource(R.string.signin_new_password),
                textStyle = type.body,
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(
                    keyboardType = KeyboardType.Password,
                    capitalization = KeyboardCapitalization.None,
                    autoCorrectEnabled = false,
                    imeAction = ImeAction.Send
                ),
                keyboardActions = KeyboardActions(onSend = { onSubmit() }),
                modifier = Modifier
                    .fillMaxWidth()
                    .semantics { contentType = ContentType.Password }
                    .background(colors.tertiarySystemBackground, RoundedCornerShape(10.dp))
                    .padding(12.dp)
            )
        } else if (login.canFill && !login.faceId && !login.shared) {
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
                SignInWarning(stringResource(R.string.signin_always_sensitive, project))
            }
        }
    }
}
