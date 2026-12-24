/** What a file may be, and how its text is read. */
const BROKEN = "\uFFFD";
const SAVE_AGAIN = "Open it in your text program and save it again as UTF-8, or copy the text and paste it here.";
const WRONG_KIND = "This is not a text file. Use a .txt file, or copy the text and paste it here.";

/** The text of a text file. A letter that cannot be read for certain refuses the file: a broken letter can change what a note says. */
export function readText(buf: Buffer): { text: string } | { problem: string } {
  if (["%PDF-", "PK\u0003\u0004", "{\\rtf"].some((x) => buf.subarray(0, x.length).toString("latin1") === x)) return { problem: WRONG_KIND };
  const from = buf[0] === 0xff && buf[1] === 0xfe ? "utf-16le" : buf[0] === 0xfe && buf[1] === 0xff ? "utf-16be" : "utf-8";
  let text: string;
  try {
    text = new TextDecoder(from, { fatal: true }).decode(buf);
  } catch {
    return { problem: `This file is not saved as UTF-8, so the app cannot read every letter for certain. ${SAVE_AGAIN}` };
  }
  if (text.includes("\0")) return { problem: WRONG_KIND };
  if (text.includes(BROKEN)) return { problem: `This file has broken letters in it (${BROKEN}). They were lost before the file came here. ${SAVE_AGAIN}` };
  if (!text.trim()) return { problem: "This file is empty." };
  return { text };
}
