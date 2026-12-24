package cx.lpm.mobile.feature.projects.services

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.envsecrets.EnvSecretStore
import cx.lpm.mobile.core.data.envsecrets.EnvSecretsState
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.EnvSecret
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.ui.PlainKeyboard
import kotlinx.coroutines.launch

/** What the cell has open over the form. */
private enum class Asking { KeychainValue, Name, OnePassword }

/**
 * A variable's value in the service editor (iOS `EnvValueCell`): typed here, or a
 * reference to where the secret is kept, chosen from the menu beside it.
 */
@Composable
internal fun EnvValueCell(
    project: String,
    row: EnvRow,
    onValue: (String) -> Unit,
    secrets: EnvSecretStore?,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    val state = secrets?.state?.collectAsStateWithLifecycle()?.value ?: EnvSecretsState()
    val secret = EnvSecret.of(row.value)
    var menu by remember(row.id) { mutableStateOf(false) }
    var asking by remember(row.id) { mutableStateOf<Asking?>(null) }
    var typed by remember(row.id) { mutableStateOf("") }
    var failed by remember(row.id) { mutableStateOf<String?>(null) }
    // A reference typed by hand stays text until the field is left; a pasted one is whole.
    var typing by remember(row.id) { mutableStateOf(false) }
    // What the field last held, which the row can trail by a few keys.
    var last by remember(row.id) { mutableStateOf<String?>(null) }
    val kept = secret.takeIf { !typing }
    val inKeychain = secret?.store == EnvSecret.Store.Keychain
    val reference =
        if (inKeychain) row.value else EnvSecret.keychainReference(project, row.key)

    fun toKeychain() {
        if (!inKeychain && row.key.trimmingWhitespace().isEmpty()) {
            asking = Asking.Name
            return
        }
        typed = if (secret == null) row.value else ""
        scope.launch {
            // One this variable already has there is used as it is, unless there's a value
            // here to put in its place.
            secrets?.look(project, listOf(reference))
            val there = secrets?.state?.value?.states?.get(reference)?.isFound == true
            if (!inKeychain && typed.trimmingWhitespace().isEmpty() && there) {
                onValue(reference)
            } else {
                asking = Asking.KeychainValue
            }
        }
    }

    fun keep() {
        val value = typed
        typed = ""
        if (value.trimmingWhitespace().isEmpty()) return
        scope.launch {
            val error = secrets?.save(project, reference, value)
            if (error == null) onValue(reference) else failed = error
        }
    }

    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        if (kept == null) {
            PlainTextField(
                value = row.value,
                onValueChange = {
                    val before = last ?: row.value
                    if (it != before) typing = EnvSecret.isTyped(it, before)
                    last = it
                    onValue(it)
                },
                placeholder = "value",
                textStyle = LpmTheme.typography.callout.copy(fontFamily = FontFamily.Monospace),
                keyboardOptions = PlainKeyboard.copy(imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }),
                modifier = Modifier
                    .weight(1f)
                    .onFocusChanged {
                        if (it.isFocused) return@onFocusChanged
                        val value = last ?: row.value
                        last = null
                        if (typing) {
                            typing = false
                            scope.launch { secrets?.look(project, listOf(value)) }
                        }
                    }
            )
        }
        Box(if (kept == null) Modifier else Modifier.weight(1f)) {
            if (kept != null) {
                KeptValue(row.value, kept, state, Modifier.clickable { menu = true })
            } else if (secrets?.available == true) {
                PlainIconButton(
                    icon = painterResource(DesignR.drawable.ic_key),
                    contentDescription = stringResource(R.string.env_secret_where),
                    onClick = { menu = true },
                    tint = LpmTheme.colors.secondaryLabel,
                    iconSize = 20.dp
                )
            }
            EnvSecretMenu(
                expanded = menu,
                onDismiss = { menu = false },
                secret = secret,
                stores = state.stores,
                onCheck = { scope.launch { secrets?.check(project, row.value) } },
                onPlain = { if (secret != null) onValue("") },
                onKeychain = ::toKeychain,
                onOnePassword = { asking = Asking.OnePassword }
            )
        }
    }
    when (asking) {
        Asking.KeychainValue -> KeychainValueAlert(
            place = EnvSecret.of(reference)?.place.orEmpty(),
            stores = state.stores,
            value = typed,
            onValue = { typed = it },
            onKeep = ::keep,
            onDismiss = { asking = null }
        )

        Asking.Name -> EnvSecretNotice(
            title = stringResource(R.string.env_secret_name_first),
            onDismiss = { asking = null }
        )

        Asking.OnePassword -> secrets?.let { store ->
            OnePasswordSheet(
                project = project,
                secrets = store,
                onPick = {
                    onValue(it)
                    scope.launch { store.check(project, it) }
                },
                onDismiss = { asking = null }
            )
        }

        null -> Unit
    }
    failed?.let {
        EnvSecretNotice(
            title = stringResource(R.string.env_secret_not_kept),
            message = it,
            onDismiss = { failed = null }
        )
    }
}

/** Where the secret is kept over the store's name, and whether it was found there. */
@Composable
private fun KeptValue(
    value: String,
    secret: EnvSecret,
    state: EnvSecretsState,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val found = state.states[value]
    val word = when (found?.state) {
        "found" -> R.string.env_secret_found
        "missing" -> R.string.env_secret_missing
        "locked" -> R.string.env_secret_locked
        "noTool" -> R.string.env_secret_no_tool
        "failed" -> R.string.env_secret_failed
        else -> null
    }
    Column(
        modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Text(
            text = secret.place,
            style = LpmTheme.typography.callout,
            maxLines = 1,
            overflow = TextOverflow.MiddleEllipsis
        )
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                text = stringResource(storeName(secret.store, state.stores)),
                style = LpmTheme.typography.caption1,
                color = colors.secondaryLabel
            )
            if (value in state.checking) {
                Text(
                    text = stringResource(R.string.env_secret_checking),
                    style = LpmTheme.typography.caption1,
                    color = colors.secondaryLabel
                )
            } else if (word != null) {
                Text(
                    text = stringResource(word),
                    style = LpmTheme.typography.caption1,
                    color = if (found?.isFound == true) colors.green else colors.orange
                )
            }
        }
    }
}
