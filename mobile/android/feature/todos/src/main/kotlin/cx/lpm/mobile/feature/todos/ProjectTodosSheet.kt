package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.AppAppearance
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.core.navigation.TodosKey

/** A project's to-dos over whatever is on screen, the Inbox's with "". */
@Composable
fun ProjectTodosSheet(
    project: String,
    session: SessionKey,
    onOpenTab: (project: String, terminalId: String) -> Unit,
    onOpenFile: (path: String) -> Unit,
    onOpenChanges: (project: String) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    PresentationScope {
        AppAppearance {
            val sheet = rememberModalSheetState()
            ModalSheet(onDismissRequest = onDismiss, modifier = modifier, state = sheet) {
                TodosRoute(
                    key = TodosKey(session, project),
                    onBack = null,
                    onOpenTab = { tabProject, terminal ->
                        onDismiss()
                        onOpenTab(tabProject, terminal)
                    },
                    onOpenFile = {
                        onDismiss()
                        onOpenFile(it)
                    },
                    onOpenChanges = {
                        onDismiss()
                        onOpenChanges(it)
                    },
                    leading = {
                        LinkButton(
                            text = stringResource(R.string.todo_done),
                            onClick = { sheet.dismiss(onDismiss) }
                        )
                    },
                    windowInsets = WindowInsets(0),
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}
