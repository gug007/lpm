package cx.lpm.mobile.feature.projects.services

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.model.EnvSecret
import cx.lpm.mobile.core.model.EnvSecretStores
import cx.lpm.mobile.feature.projects.R

/** Where a value is kept: in the config as text, on the Mac, or in 1Password. */
@Composable
internal fun EnvSecretMenu(
    expanded: Boolean,
    onDismiss: () -> Unit,
    secret: EnvSecret?,
    stores: EnvSecretStores,
    onCheck: () -> Unit,
    onPlain: () -> Unit,
    onKeychain: () -> Unit,
    onOnePassword: () -> Unit
) {
    ContextMenu(expanded = expanded, onDismissRequest = onDismiss) {
        if (secret?.store == EnvSecret.Store.OnePassword) {
            ContextMenuItem(
                title = stringResource(R.string.env_secret_check),
                onClick = onCheck,
                icon = painterResource(DesignR.drawable.ic_refresh)
            )
            ContextMenuDivider()
        }
        ContextMenuItem(
            title = stringResource(R.string.env_secret_plain),
            onClick = onPlain,
            icon = painterResource(
                if (secret == null) DesignR.drawable.ic_check else DesignR.drawable.ic_format_size
            )
        )
        ContextMenuItem(
            title = if (secret?.store == EnvSecret.Store.Keychain) {
                stringResource(R.string.env_secret_change)
            } else {
                stringResource(keychainLabel(stores))
            },
            onClick = onKeychain,
            icon = painterResource(DesignR.drawable.ic_key)
        )
        ContextMenuItem(
            title = stringResource(R.string.env_secret_one_password_pick),
            onClick = onOnePassword,
            icon = painterResource(DesignR.drawable.ic_lock)
        )
    }
}

@StringRes
internal fun storeName(store: EnvSecret.Store, stores: EnvSecretStores): Int = when {
    store == EnvSecret.Store.OnePassword -> R.string.env_secret_one_password
    stores.keychain == "windows" -> R.string.env_secret_credentials
    stores.keychain == "linux" -> R.string.env_secret_computer
    else -> R.string.env_secret_keychain
}

@StringRes
internal fun keychainLabel(stores: EnvSecretStores): Int = when (stores.keychain) {
    "windows" -> R.string.env_secret_credentials_on
    "linux" -> R.string.env_secret_computer_on
    else -> R.string.env_secret_keychain_on
}
