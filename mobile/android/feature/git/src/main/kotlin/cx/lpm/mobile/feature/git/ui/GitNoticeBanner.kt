package cx.lpm.mobile.feature.git.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.git.GitNextStep
import cx.lpm.mobile.core.data.git.GitNotice
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.GitNoticePill
import cx.lpm.mobile.feature.git.R as GitR

/**
 * A finished Git op's short confirmation ("Committed successfully", "Pushed") at the
 * top of the screen, until the store lets it go. A discard the Mac kept a copy of
 * ends in Undo, which hands [onUndo] that copy's id; a push
 * ends in what usually comes next, which goes to [onNext].
 */
@Composable
internal fun GitNoticeBanner(
    notice: GitNotice?,
    modifier: Modifier = Modifier,
    onUndo: (id: String) -> Unit = {},
    onNext: (GitNextStep) -> Unit = {}
) {
    AnimatedContent(
        targetState = notice,
        modifier = modifier,
        contentAlignment = Alignment.TopCenter,
        transitionSpec = {
            (slideInVertically(tween(NOTICE_MS)) { -it } + fadeIn(tween(NOTICE_MS))) togetherWith
                (slideOutVertically(tween(NOTICE_MS)) { -it } + fadeOut(tween(NOTICE_MS)))
        },
        label = "git-notice"
    ) { shown ->
        if (shown == null) return@AnimatedContent
        GitNoticePill(
            notice = shown,
            onUndo = onUndo,
            onNext = onNext,
            modifier = Modifier.padding(horizontal = 16.dp).padding(top = 8.dp)
        )
    }
}

private const val NOTICE_MS = 200
