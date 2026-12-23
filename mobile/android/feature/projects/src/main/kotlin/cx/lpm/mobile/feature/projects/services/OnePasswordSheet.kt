package cx.lpm.mobile.feature.projects.services

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.envsecrets.EnvSecretStore
import cx.lpm.mobile.core.data.envsecrets.SecretsRead
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.NavigationRow
import cx.lpm.mobile.core.designsystem.component.SearchField
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.EnvSecret
import cx.lpm.mobile.core.model.OnePasswordField
import cx.lpm.mobile.core.model.OnePasswordItem
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.projects.R

/**
 * An item in the Mac's 1Password, then the field of it that holds the value (iOS
 * `OnePasswordPicker`), by name only.
 */
@Composable
internal fun OnePasswordSheet(
    project: String,
    secrets: EnvSecretStore,
    onPick: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val sheet = rememberModalSheetState()
    var item by remember { mutableStateOf<OnePasswordItem?>(null) }
    var query by remember { mutableStateOf("") }
    var tries by remember { mutableIntStateOf(0) }
    var items by remember { mutableStateOf<SecretsRead<List<OnePasswordItem>>?>(null) }
    var fields by remember(item) { mutableStateOf<SecretsRead<List<OnePasswordField>>?>(null) }
    LaunchedEffect(tries, item) {
        val opened = item
        if (opened != null) {
            fields = secrets.fields(project, opened)
        } else if (items !is SecretsRead.Done) {
            items = secrets.items(project)
        }
    }
    val retry = {
        items = items as? SecretsRead.Done
        fields = null
        tries += 1
    }
    val pick = { reference: String ->
        onPick(reference)
        sheet.dismiss(onDismiss)
    }
    ModalSheet(onDismissRequest = onDismiss, state = sheet) {
        LpmTopBar(
            title = item?.title ?: stringResource(R.string.env_secret_one_password),
            modifier = Modifier.padding(top = 16.dp),
            windowInsets = WindowInsets(0),
            leading = {
                if (item == null) {
                    GlassCapsuleButton(
                        text = stringResource(R.string.cancel),
                        onClick = { sheet.dismiss(onDismiss) }
                    )
                } else {
                    GlassIconButton(
                        icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                        contentDescription = stringResource(R.string.back),
                        onClick = { item = null }
                    )
                }
            }
        )
        if (item == null) {
            SearchField(
                query = query,
                onQueryChange = { query = it },
                placeholder = stringResource(R.string.env_secret_search),
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
            )
        }
        val pasted = EnvSecret.of(query)?.takeIf { it.store == EnvSecret.Store.OnePassword }
        when {
            item != null -> SecretList(
                read = fields,
                none = stringResource(R.string.env_secret_no_fields),
                onRetry = retry,
                rows = { it }
            ) { FieldRow(it, onClick = { pick(it.reference) }) }

            pasted != null -> ListSection(Modifier.padding(top = 8.dp)) {
                NavigationRow(pasted.place, onClick = { pick(query.trimmingWhitespace()) })
            }

            else -> SecretList(
                read = items,
                none = stringResource(R.string.env_secret_no_match),
                onRetry = retry,
                rows = { all -> all.matching(query) }
            ) { NavigationRow(it.title, onClick = { item = it }, value = it.vault) }
        }
    }
}

private fun List<OnePasswordItem>.matching(query: String): List<OnePasswordItem> {
    val needle = query.trimmingWhitespace()
    return filter { needle.isEmpty() || "${it.title} ${it.vault}".contains(needle, true) }
}

@Composable
private fun FieldRow(field: OnePasswordField, onClick: () -> Unit) {
    val colors = LpmTheme.colors
    ListRow(
        onClick = onClick,
        trailing = {
            Text(
                field.section,
                style = LpmTheme.typography.body,
                color = colors.secondaryLabel
            )
        }
    ) {
        Icon(
            painter = painterResource(
                if (field.secret) DesignR.drawable.ic_key else DesignR.drawable.ic_format_size
            ),
            contentDescription = null,
            tint = colors.tint,
            modifier = Modifier.size(22.dp)
        )
        Spacer(Modifier.width(12.dp))
        Text(field.label, style = LpmTheme.typography.body, modifier = Modifier.weight(1f))
    }
}

/** One of 1Password's lists, or what stands in for it while it isn't there to show. */
@Composable
private fun <T> SecretList(
    read: SecretsRead<List<T>>?,
    none: String,
    onRetry: () -> Unit,
    rows: (List<T>) -> List<T>,
    row: @Composable (T) -> Unit
) {
    if (read is SecretsRead.Done) {
        val shown = rows(read.value)
        if (shown.isNotEmpty()) {
            Column(
                Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(top = 8.dp, bottom = 24.dp)
            ) {
                ListSection { shown.forEach { row(it) } }
            }
            return
        }
    }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        when (read) {
            null -> ActivityIndicator()

            is SecretsRead.Done ->
                EmptyState(title = none, icon = painterResource(DesignR.drawable.ic_search))

            is SecretsRead.Failed -> EmptyState(
                title = stringResource(R.string.env_secret_cant_open),
                icon = painterResource(DesignR.drawable.ic_lock),
                description = read.error,
                action = stringResource(R.string.env_secret_retry),
                onAction = onRetry
            )
        }
    }
}
