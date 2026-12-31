package cx.lpm.mobile.feature.config.add

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.TextFieldRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SshFault
import cx.lpm.mobile.feature.config.R
import cx.lpm.mobile.feature.config.ui.PlainKeyboard

/** A saved host to fill the server's fields in, the connection, then the key and the folder. */
@Composable
internal fun SshSections(state: AddProjectUiState, actions: AddProjectActions) {
    if (state.sshHostsLoading) {
        ListSection {
            ListRow {
                ActivityIndicator(size = ActivityIndicatorSize.Small)
                Text(
                    text = stringResource(R.string.config_ssh_loading),
                    style = LpmTheme.typography.body,
                    color = LpmTheme.colors.secondaryLabel,
                    modifier = Modifier.padding(start = 8.dp)
                )
            }
        }
    }
    if (state.sshHosts.isNotEmpty()) HostPicker(state, actions)
    if (!state.sshFieldsVisible) return
    val draft = state.draft
    val fault = state.sshCheck.fault
    val inFolder = fault?.field == SshFault.Field.Key || fault?.field == SshFault.Field.Dir
    ListSection(
        header = stringResource(R.string.config_ssh_connection),
        headerStyle = ListHeaderStyle.Title,
        footer = fault?.words?.takeUnless { inFolder }
            ?: stringResource(R.string.config_ssh_connection_footer),
        footerColor = footerColor(fault != null && !inFolder)
    ) {
        SshHostField(
            draft = draft,
            color = fieldColor(fault, SshFault.Field.Host),
            onHost = actions.onHost,
            onLeave = actions.onLeaveHost
        )
        TextFieldRow(
            value = draft.user,
            onValueChange = actions.onUser,
            placeholder = stringResource(R.string.config_ssh_user),
            keyboardOptions = PlainKeyboard,
            textColor = fieldColor(fault, SshFault.Field.User)
        )
        TextFieldRow(
            value = draft.port,
            onValueChange = actions.onPort,
            placeholder = stringResource(R.string.config_ssh_port),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            textColor = fieldColor(fault, SshFault.Field.Port)
        )
    }
    ListSection(
        footer = fault?.words?.takeIf { inFolder }
            ?: stringResource(R.string.config_ssh_identity_footer),
        footerColor = footerColor(inFolder)
    ) {
        TextFieldRow(
            value = draft.identityFile,
            onValueChange = actions.onIdentityFile,
            placeholder = stringResource(R.string.config_ssh_identity),
            keyboardOptions = PlainKeyboard,
            textColor = fieldColor(fault, SshFault.Field.Key)
        )
        TextFieldRow(
            value = draft.remoteDir,
            onValueChange = actions.onRemoteDir,
            placeholder = stringResource(R.string.config_ssh_dir),
            keyboardOptions = PlainKeyboard,
            textColor = fieldColor(fault, SshFault.Field.Dir)
        )
    }
}

@Composable
private fun HostPicker(state: AddProjectUiState, actions: AddProjectActions) {
    val select = stringResource(R.string.config_ssh_select)
    val manual = stringResource(R.string.config_ssh_manual)
    val labels = state.sshHosts.associate { host ->
        host.name to if (host.user.isEmpty()) {
            host.name
        } else {
            stringResource(R.string.config_ssh_host_label, host.name, host.user)
        }
    }
    ListSection(footer = stringResource(R.string.config_ssh_pick_footer)) {
        PickerRow(
            title = stringResource(R.string.config_ssh_pick),
            options = listOf("") + state.sshHosts.map { it.name } + MANUAL_HOST_PICK,
            selected = state.draft.hostPick,
            onSelect = actions.onHostPick,
            optionLabel = { pick ->
                when (pick) {
                    "" -> select
                    MANUAL_HOST_PICK -> manual
                    else -> labels[pick] ?: pick
                }
            }
        )
    }
}

/** The field a server's answer points at reads red until it is changed. */
@Composable
private fun fieldColor(fault: SshFault?, field: SshFault.Field): Color =
    if (fault?.field == field) LpmTheme.colors.red else LpmTheme.colors.label

@Composable
private fun footerColor(wrong: Boolean): Color =
    if (wrong) LpmTheme.colors.red else LpmTheme.colors.secondaryLabel
