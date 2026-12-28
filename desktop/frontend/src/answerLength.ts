const MOST_ANSWER = 10_000;
const MOST_FIELD = 1000;

export const ANSWER_TOO_LONG = "That answer is too long. Keep it under 10,000 characters.";
export const FIELD_TOO_LONG = "That answer is too long. Keep it under 1,000 characters.";
export const NOTE_TOO_LONG = "That note is too long. Keep it under 1,000 characters.";

const over = (text: string, most: number): boolean => text.length > most && [...text.trim()].length > most;

/** Whether an answer in one's own words is more than goes in from here: it goes nowhere
 *  then, and is never cut. */
export const tooLong = (text: string): boolean => over(text, MOST_ANSWER);

/** Whether a form's field or a note is over what the Mac takes, from a phone too. */
export const fieldTooLong = (text: string): boolean => over(text, MOST_FIELD);
