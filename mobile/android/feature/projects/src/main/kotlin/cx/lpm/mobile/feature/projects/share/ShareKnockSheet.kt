package cx.lpm.mobile.feature.projects.share

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.SecondaryButton
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.ShareGuest
import cx.lpm.mobile.core.model.ShareKnock
import cx.lpm.mobile.core.model.ShareWaiting
import cx.lpm.mobile.core.model.TabShare
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.feature.projects.R

/**
 * The session's first person at a shared tab's door over whatever is open (iOS
 * `ShareKnockSheets`), until the Mac's list moves past them. Swiping it away leaves them
 * waiting in the tab's Share sheet rather than turning them away.
 */
@Composable
fun ShareKnockRoute(session: SessionKey = SessionKey.Live) {
    val viewModel = shareTabViewModel(session)
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    // Plays for the Share sheet too, which this outlives.
    HapticEffect(state.shares.feedback)
    val knock = state.shares.shownKnock ?: return
    key(knock.id) {
        ShareKnockSheet(
            knock = knock,
            macLabel = state.macLabel,
            projectLabel = state.projectLabel(knock.share.project),
            more = maxOf(0, state.shares.knocks.size - 1),
            busy = state.shares.busy,
            actions = viewModel,
            onDismiss = { viewModel.setAside(knock) }
        )
    }
}

@Composable
private fun ShareKnockSheet(
    knock: ShareKnock,
    macLabel: String,
    projectLabel: String,
    more: Int,
    busy: Boolean,
    actions: ShareActions,
    onDismiss: () -> Unit
) {
    val sheet = rememberModalSheetState(medium = true)
    ModalSheet(onDismissRequest = onDismiss, state = sheet, fullHeight = false, plain = true) {
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            when (knock) {
                is ShareKnock.Join -> Join(
                    knock.share,
                    projectLabel,
                    knock.waiting,
                    busy,
                    actions
                )

                is ShareKnock.Ask -> Ask(knock.share, knock.guest, macLabel, busy, actions)
            }
            if (more > 0) {
                Text(
                    stringResource(R.string.share_more_waiting, more),
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        }
    }
}

@Composable
private fun Header(name: String, title: String, subtitle: String) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        SharePersonAvatar(name)
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = LpmTheme.typography.headline, color = LpmTheme.colors.label)
            Text(
                subtitle,
                style = LpmTheme.typography.subheadline,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}

@Composable
private fun Join(
    share: TabShare,
    projectLabel: String,
    waiting: ShareWaiting,
    busy: Boolean,
    actions: ShareActions
) {
    // The tab and the project it's in: most tabs that run an agent share its name.
    val place = if (projectLabel.isEmpty()) {
        share.label
    } else {
        stringResource(R.string.share_knock_tab, share.label, projectLabel)
    }
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Header(
            waiting.name,
            stringResource(R.string.share_wants_join, waiting.name),
            stringResource(R.string.share_knock_place, waiting.via.label, place)
        )
        if (waiting.code.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(waiting.code, style = LpmTheme.typography.largeTitle)
                Text(
                    stringResource(R.string.share_knock_same_four, waiting.name),
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        }
        if (share.canType) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painterResource(DesignR.drawable.ic_keyboard_alt),
                    contentDescription = null,
                    tint = LpmTheme.colors.orange,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    stringResource(R.string.share_let_in_types, waiting.name),
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.orange
                )
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            ProminentButton(
                text = stringResource(R.string.share_let_in),
                onClick = { actions.respond(share, waiting, allow = true) },
                enabled = !busy,
                modifier = Modifier.fillMaxWidth()
            )
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SecondaryButton(
                    text = stringResource(R.string.share_let_in_watch),
                    onClick = { actions.respond(share, waiting, allow = true, canType = false) },
                    enabled = !busy,
                    modifier = Modifier.weight(1f),
                    textStyle = LpmTheme.typography.subheadline
                )
                SecondaryButton(
                    text = stringResource(R.string.share_let_in_type),
                    onClick = { actions.respond(share, waiting, allow = true, canType = true) },
                    enabled = !busy,
                    modifier = Modifier.weight(1f),
                    textStyle = LpmTheme.typography.subheadline
                )
            }
            SecondaryButton(
                text = stringResource(R.string.share_deny),
                onClick = { actions.respond(share, waiting, allow = false) },
                enabled = !busy,
                contentColor = LpmTheme.colors.red,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

@Composable
private fun Ask(
    share: TabShare,
    guest: ShareGuest,
    macLabel: String,
    busy: Boolean,
    actions: ShareActions
) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Header(
            guest.name,
            stringResource(R.string.share_asks_title, guest.name),
            stringResource(R.string.share_asks_place, share.label, guest.via.label)
        )
        Text(
            stringResource(R.string.share_asks_note, guest.name, macLabel),
            style = LpmTheme.typography.subheadline,
            color = LpmTheme.colors.label
        )
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SecondaryButton(
                text = stringResource(R.string.share_not_now),
                onClick = { actions.declineAsk(share, guest) },
                enabled = !busy,
                modifier = Modifier.weight(1f)
            )
            ProminentButton(
                text = stringResource(R.string.share_let_type, guest.name),
                onClick = { actions.setGuestCanType(share, guest, true) },
                enabled = !busy,
                modifier = Modifier.weight(1f)
            )
        }
    }
}
