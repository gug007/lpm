package cx.lpm.mobile.core.ui.picture

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ChangedPicture
import cx.lpm.mobile.core.model.lastPathComponent
import cx.lpm.mobile.core.ui.R
import kotlinx.coroutines.launch

/**
 * A changed picture, before and after (iOS `ChangedPictureView`): side by side, or one
 * over the other with a slider that moves the line between them or fades from one to
 * the other. It's read while its row is on screen, and let go with it.
 */
@Composable
fun ChangedPictureView(
    picture: ChangedPicture,
    pictures: ChangedPictures,
    modifier: Modifier = Modifier
) {
    // What's shown stays until the new version is here.
    val versions = remember { mutableStateMapOf<ChangedPicture.Side, PictureVersion>() }
    LaunchedEffect(picture, pictures) {
        picture.sides.forEach { side ->
            launch { versions[side] = pictures.load(picture, side) }
        }
    }
    val way by pictures.compares.collectAsStateWithLifecycle(pictures.compare)
    fun version(side: ChangedPicture.Side) = if (side in picture.sides) {
        versions[side] ?: PictureVersion.Loading
    } else {
        PictureVersion.Absent
    }
    ChangedPictureContent(
        picture = picture,
        old = version(ChangedPicture.Side.Old),
        new = version(ChangedPicture.Side.New),
        way = way,
        onWay = pictures::setCompare,
        modifier = modifier
    )
}

@Composable
internal fun ChangedPictureContent(
    picture: ChangedPicture,
    old: PictureVersion,
    new: PictureVersion,
    way: PictureCompare,
    onWay: (PictureCompare) -> Unit,
    modifier: Modifier = Modifier
) {
    val before = old as? PictureVersion.Shown
    val after = new as? PictureVersion.Shown
    Column(
        modifier.fillMaxWidth().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (before != null && after != null && before.stamp == after.stamp) {
            ChangedPictureSide(
                after,
                picture.name(ChangedPicture.Side.New),
                sameLabel(picture),
                LpmTheme.colors.secondaryLabel
            )
            return@Column
        }
        // There while they load, so the row keeps its height.
        if (old.isPicture && new.isPicture) {
            val label = stringResource(R.string.ui_picture_compare)
            SegmentedControl(
                options = PictureCompare.entries.map { stringResource(it.label) },
                selectedIndex = way.ordinal,
                onSelect = { onWay(PictureCompare.entries[it]) },
                modifier = Modifier.semantics { contentDescription = label }
            )
        }
        if (way != PictureCompare.Sides && before != null && after != null) {
            ChangedPictureLayers(before, after, way)
        } else {
            Sides(picture, old, new)
        }
    }
}

@Composable
private fun Sides(picture: ChangedPicture, old: PictureVersion, new: PictureVersion) {
    val colors = LpmTheme.colors
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        if (old != PictureVersion.Absent) {
            ChangedPictureSide(
                old,
                picture.name(ChangedPicture.Side.Old),
                stringResource(
                    if (new == PictureVersion.Absent) {
                        R.string.ui_git_status_deleted
                    } else {
                        R.string.ui_picture_before
                    }
                ),
                colors.red,
                Modifier.weight(1f)
            )
        }
        if (new != PictureVersion.Absent || old == PictureVersion.Absent) {
            ChangedPictureSide(
                new,
                picture.name(ChangedPicture.Side.New),
                stringResource(
                    if (old == PictureVersion.Absent) {
                        R.string.ui_git_status_added
                    } else {
                        R.string.ui_picture_after
                    }
                ),
                colors.green,
                Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun sameLabel(picture: ChangedPicture): String {
    val old = picture.oldPath
    if (old == null || old == picture.path) return stringResource(R.string.ui_picture_same)
    return stringResource(R.string.ui_picture_same_renamed, lastPathComponent(old))
}
