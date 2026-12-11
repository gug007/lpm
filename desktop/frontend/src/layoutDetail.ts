// A detail either builder places: a project row's, or one only a board card has.
import { CARD_ONLY_DETAILS, CARD_ONLY_INFO, type CardOnlyDetail } from "./boardCardLayout";
import { ROW_DETAIL_INFO, type RowDetailInfo } from "./sidebarRowDetails";
import type { RowDetail } from "./sidebarRowLayout";

export type LayoutDetail = RowDetail | CardOnlyDetail;

const isCardOnlyDetail = (d: LayoutDetail): d is CardOnlyDetail =>
  (CARD_ONLY_DETAILS as readonly string[]).includes(d);

export function detailInfo(detail: LayoutDetail): RowDetailInfo {
  return isCardOnlyDetail(detail) ? CARD_ONLY_INFO[detail] : ROW_DETAIL_INFO[detail];
}
