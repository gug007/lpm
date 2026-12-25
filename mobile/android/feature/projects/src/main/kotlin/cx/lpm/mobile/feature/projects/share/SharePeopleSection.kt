package cx.lpm.mobile.feature.projects.share

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.tabshare.TabShareState
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmSwitch
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.ProminentButtonSize
import cx.lpm.mobile.core.designsystem.component.SecondaryButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ShareGuest
import cx.lpm.mobile.core.model.ShareVia
import cx.lpm.mobile.core.model.ShareWaiting
import cx.lpm.mobile.core.model.TabShare
import cx.lpm.mobile.feature.projects.R
import kotlinx.coroutines.delay

/**
 * The people in a shared tab, in its Share sheet (iOS `SharePeopleSection`): those asking
 * to join, with the four emoji they see too, then those let in, with what each may do.
 */
@Composable
internal fun SharePeopleSection(share: TabShare, shares: TabShareState, actions: ShareActions) {
    ListSection(
        header = stringResource(R.string.share_people),
        headerAction = if (share.anyoneTypes) {
            {
                LinkButton(
                    text = stringResource(R.string.share_take_keyboards),
                    onClick = { actions.takeKeyboards(share) },
                    enabled = !shares.busy,
                    color = LpmTheme.colors.orange,
                    textStyle = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold)
                )
            }
        } else {
            null
        },
        footer = stringResource(R.string.share_people_footer)
    ) {
        if (share.waiting.isEmpty() && share.guests.isEmpty()) {
            ListRow {
                Text(
                    stringResource(R.string.share_nobody),
                    style = LpmTheme.typography.subheadline,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        }
        share.waiting.forEach { w ->
            key(w.id) {
                ShareWaitingRow(w) { allow -> actions.respond(share, w, allow) }
            }
        }
        share.guests.forEach { g ->
            key(g.id) { SharePersonRow(share, g, shares, actions) }
        }
    }
}

/** Someone asking to join: Deny or Let In (iOS `ShareWaitingRow`). */
@Composable
private fun ShareWaitingRow(waiting: ShareWaiting, onRespond: (Boolean) -> Unit) {
    ListRow {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                SharePersonAvatar(waiting.name)
                Column {
                    Text(
                        stringResource(R.string.share_wants_join, waiting.name),
                        style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium)
                    )
                    Text(
                        stringResource(R.string.share_from, waiting.via.label),
                        style = LpmTheme.typography.caption1,
                        color = LpmTheme.colors.secondaryLabel
                    )
                }
            }
            if (waiting.code.isNotEmpty()) {
                val seen = stringResource(R.string.share_they_see, waiting.code)
                Text(
                    waiting.code,
                    style = LpmTheme.typography.title3,
                    modifier = Modifier.clearAndSetSemantics { contentDescription = seen }
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SecondaryButton(
                    text = stringResource(R.string.share_deny),
                    onClick = { onRespond(false) },
                    modifier = Modifier.weight(1f),
                    contentColor = LpmTheme.colors.red,
                    textStyle = LpmTheme.typography.subheadline.copy(
                        fontWeight = FontWeight.SemiBold
                    )
                )
                ProminentButton(
                    text = stringResource(R.string.share_let_in),
                    onClick = { onRespond(true) },
                    modifier = Modifier.weight(1f),
                    size = ProminentButtonSize.Regular
                )
            }
        }
    }
}

/**
 * Someone let in: how they joined, what they're doing, a switch for typing, Remove, and
 * their ask to type while it waits (iOS `SharePersonRow`).
 */
@Composable
private fun SharePersonRow(
    share: TabShare,
    guest: ShareGuest,
    shares: TabShareState,
    actions: ShareActions
) {
    ListRow(modifier = Modifier.alpha(if (guest.connected) 1f else 0.6f)) {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                SharePersonAvatar(guest.name, away = !guest.connected)
                Column(Modifier.weight(1f)) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            guest.name,
                            style = LpmTheme.typography.subheadline.copy(
                                fontWeight = FontWeight.Medium
                            ),
                            maxLines = 1
                        )
                        TypingBadge(guest, shares)
                    }
                    Text(
                        stringResource(
                            if (guest.via == ShareVia.Browser) {
                                R.string.share_status_from_browser
                            } else {
                                R.string.share_status_from_lpm
                            },
                            guest.status
                        ),
                        style = LpmTheme.typography.caption1,
                        color = LpmTheme.colors.secondaryLabel
                    )
                }
                LpmSwitch(
                    checked = guest.canType,
                    onCheckedChange = { actions.setGuestCanType(share, guest, it) },
                    enabled = !shares.busy,
                    contentDescription = stringResource(R.string.share_can_type, guest.name)
                )
                PlainIconButton(
                    icon = painterResource(DesignR.drawable.ic_cancel_fill),
                    contentDescription = stringResource(R.string.share_remove, guest.name),
                    onClick = { if (!shares.busy) actions.removeGuest(share, guest) },
                    tint = LpmTheme.colors.secondaryLabel
                )
            }
            if (guest.asked) {
                Row(
                    Modifier
                        .fillMaxWidth()
                        .background(
                            LpmTheme.colors.teal.copy(alpha = 0.12f),
                            RoundedCornerShape(10.dp)
                        )
                        .padding(8.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        stringResource(R.string.share_asks_type),
                        style = LpmTheme.typography.subheadline,
                        modifier = Modifier.weight(1f)
                    )
                    SecondaryButton(
                        text = stringResource(R.string.share_not_now),
                        onClick = { actions.declineAsk(share, guest) },
                        textStyle = LpmTheme.typography.subheadline
                    )
                    val allow = stringResource(R.string.share_let_type, guest.name)
                    ProminentButton(
                        text = stringResource(R.string.share_allow),
                        onClick = { actions.setGuestCanType(share, guest, true) },
                        modifier = Modifier.semantics { contentDescription = allow },
                        size = ProminentButtonSize.Regular
                    )
                }
            }
        }
    }
}

/** "Typing now" for a few seconds after the Mac said they typed: one wake to take it down. */
@Composable
private fun TypingBadge(guest: ShareGuest, shares: TabShareState) {
    val typedAt = shares.typedAt[guest.id]
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(typedAt) {
        now = System.currentTimeMillis()
        val left = (typedAt ?: return@LaunchedEffect) + TabShareState.TYPING_FOR_MS - now
        if (left <= 0) return@LaunchedEffect
        delay(left)
        now = System.currentTimeMillis()
    }
    if (!shares.typingNow(guest, now)) return
    Row(
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(DesignR.drawable.ic_keyboard_alt),
            contentDescription = null,
            tint = LpmTheme.colors.orange,
            modifier = Modifier.size(12.dp)
        )
        Text(
            stringResource(R.string.share_typing_now),
            style = LpmTheme.typography.caption2.copy(fontWeight = FontWeight.SemiBold),
            color = LpmTheme.colors.orange
        )
    }
}

private val avatarTints = listOf(
    Color(0xFF0A84FF),
    Color(0xFFBF5AF2),
    Color(0xFFFF375F),
    Color(0xFFFF9F0A),
    Color(0xFF40C8E0),
    Color(0xFF5E5CE6),
    Color(0xFF30D158),
    Color(0xFFAC8E68)
)

/**
 * A person's initial in a circle, the color picked by their name, as the desktop's
 * avatars are (iOS `SharePersonAvatar`).
 */
@Composable
internal fun SharePersonAvatar(name: String, away: Boolean = false) {
    val sum = name.codePoints().toArray().sum()
    val tint = avatarTints[sum % avatarTints.size]
    Box(
        Modifier
            .size(32.dp)
            .background(tint.copy(alpha = if (away) 0.45f else 1f), CircleShape),
        contentAlignment = Alignment.Center
    ) {
        Text(
            name.firstOrNull()?.uppercase() ?: "?",
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = Color.White,
            modifier = Modifier.clearAndSetSemantics { }
        )
    }
}
