// Letters Unicode doesn't take apart into a plain one and its mark.
const WHOLE: Record<string, string> = {
  æ: "ae",
  đ: "d",
  ð: "d",
  ħ: "h",
  ı: "i",
  ł: "l",
  ø: "o",
  œ: "oe",
  ß: "ss",
  ŧ: "t",
  þ: "th",
};

/** `text` in lower case with Latin letters freed of their accents, for names
 *  that can only hold a to z: "Über Café" is "uber cafe". */
export const plainLetters = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/[æđðħıłøœßŧþ]/g, (letter) => WHOLE[letter]);
