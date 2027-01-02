import { StorageKey } from "../config/values";
import { parseProject, type Project } from "../models/model";

function metadata(folder = "", tags = "") {
  return {
    folder: folder.trim().slice(0, 60),
    tags: [...new Set(tags.slice(0, 200).split(",").map(tag => tag.trim()).filter(Boolean))].join(", "),
  };
}

export function saveVersion(storage: Storage, project: Project, name: string, folder = "", tags = "") {
  const key = StorageKey.versionPrefix + crypto.randomUUID();
  const value = { ...metadata(folder, tags), saved: Date.now(), project: parseProject({ ...project, name: name.trim() || project.name }) };
  storage.setItem(key, JSON.stringify(value));
  return { ...value, key };
}

export function readVersions(storage: Storage) {
  const versions: ReturnType<typeof saveVersion>[] = [];
  let invalid = 0;
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(StorageKey.versionPrefix)) continue;
    try {
      const data = JSON.parse(storage.getItem(key)!);
      if (!Number.isSafeInteger(data.saved) || !Number.isFinite(new Date(data.saved).getTime()))
        throw Error("Invalid date");
      versions.push({ ...metadata(data.folder, data.tags), key, saved: data.saved, project: parseProject(data.project) });
    } catch {
      invalid++;
    }
  }
  versions.sort((a, b) => b.saved - a.saved);
  return { versions, invalid };
}
