package cx.lpm.mobile.feature.mac.signin

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SignInLogin
import cx.lpm.mobile.feature.mac.R

/**
 * The account the Mac would sign in with: its name, and with more than one saved for
 * the site a menu of all of them (iOS `SignInLoginBox.account`).
 */
@Composable
internal fun SignInAccount(
    login: SignInLogin,
    accounts: List<SignInLogin>,
    project: String,
    busy: Boolean,
    onPick: (String) -> Unit
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    if (accounts.size < 2) {
        Text(login.username, style = type.body, color = colors.label, maxLines = 1)
        return
    }
    var open by remember { mutableStateOf(false) }
    val opens = stringResource(R.string.signin_other_accounts)
    Box {
        Row(
            Modifier.clickable(
                enabled = !busy,
                onClickLabel = opens,
                role = Role.Button
            ) { open = true },
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                login.username,
                style = type.body,
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false)
            )
            Icon(
                painterResource(DesignR.drawable.ic_unfold_more),
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(16.dp)
            )
        }
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            val now = remember { System.currentTimeMillis() / 1000 }
            accounts.forEach { account ->
                val on = account.id == login.id
                ContextMenuItem(
                    title = account.username,
                    subtitle = account.about(project, now),
                    icon = if (on) painterResource(DesignR.drawable.ic_check) else null,
                    iconDescription = if (on) stringResource(R.string.signin_account_on) else null,
                    onClick = { if (!on) onPick(account.id) }
                )
            }
        }
    }
}
