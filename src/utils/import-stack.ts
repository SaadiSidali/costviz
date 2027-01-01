import { parseProject } from "../models/model";

export async function importStack(file: File) {
  if (file.size > 8 * 1024 * 1024) throw Error("Choose a file up to 8 MB.");
  const text = await file.text();
  return parseProject(JSON.parse(text));
}
