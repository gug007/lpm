import { BrowserOpenURL } from "../../../bridge/runtime";
import { lessonUrl } from "../../lessons";
import { openMainView } from "../../openMainView";

export const openLesson = (id: string) => BrowserOpenURL(lessonUrl(id));

export const openLessonsView = () => openMainView("lessons");
