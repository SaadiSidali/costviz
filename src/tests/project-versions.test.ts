import { expect, it } from "vitest";
import { makeProject } from "../models/model";
import { StorageKey } from "../config/values";
import { readVersions, saveVersion } from "../store/project-versions";

it("keeps same-name versions independent and leaves damaged records intact", () => {
  const data = new Map([[StorageKey.versionPrefix + "bad", "broken"]]);
  const storage: Storage = {
    clear: () => data.clear(),
    removeItem: (key) => data.delete(key),
    get length() { return data.size; },
    key: (i: number) => Array.from(data.keys())[i],
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  };
  const project = makeProject("edge");
  saveVersion(storage, project, "Design");
  project.workload.users = 7;
  saveVersion(storage, project, "Design");
  const { versions, invalid } = readVersions(storage);
  expect(versions).toHaveLength(2);
  expect(new Set(versions.map(v => v.project.workload.users)).size).toBe(2);
  expect(invalid).toBe(1);
  expect(data.size).toBe(3);
});
