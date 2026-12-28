package cx.lpm.mobile.feature.git.review

import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.feature.git.GitSlots

/** A project's review over what asked about it, closed back to that. */
@Composable
fun GitReviewSheet(
    session: SessionKey,
    project: String,
    onNavigate: (NavKey) -> Unit,
    onDismiss: () -> Unit,
    slots: GitSlots = GitSlots()
) = PresentationScope {
    val sheet = rememberModalSheetState()
    ModalSheet(onDismissRequest = onDismiss, state = sheet, plain = true) {
        GitReviewRoute(
            key = GitReviewKey(project, session),
            onNavigate = onNavigate,
            onBack = { sheet.dismiss(onDismiss) },
            slots = slots,
            inSheet = true
        )
    }
}
