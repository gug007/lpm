import { useMemo } from "react";
import type { CommitFile } from "../../gitHistory";
import { DiffViewer } from "../DiffViewer";
import { isSourceImage } from "../fileMedia";
import { isChangedImage } from "../review/changedImage";
import { ImageDiff } from "../review/ImageDiff";
import { useImageDiffWay } from "../review/imageDiffWay";
import { SvgViewToggle } from "../review/SvgViewToggle";

interface CommitFileChangesProps {
  projectPath: string;
  hash: string;
  file: CommitFile;
  patch: string;
  loading: boolean;
}

/** What a commit did to one file: its patch, or a picture before and after. */
export function CommitFileChanges({ projectPath, hash, file, patch, loading }: CommitFileChangesProps) {
  const review = useMemo(
    () => ({ root: projectPath, mode: "base" as const, base: `${hash}^`, head: hash }),
    [projectPath, hash],
  );
  const svg = isSourceImage(file.path);
  const svgPicture = useImageDiffWay((s) => svg && s.svgPicture);
  const picture = svg ? svgPicture : isChangedImage(file.path);
  return (
    <>
      {svg && (
        <div className="flex justify-end px-3 py-1">
          <SvgViewToggle />
        </div>
      )}
      {picture ? (
        <ImageDiff key={file.path} review={review} path={file.path} status={file.status} oldPath={file.oldPath ?? undefined} />
      ) : (
        <DiffViewer diff={patch} loading={loading} filePath={file.path} />
      )}
    </>
  );
}
