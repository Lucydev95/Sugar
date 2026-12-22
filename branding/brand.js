// Replaces Electron's name, version and icon inside the Windows program. Task
// Manager, the volume mixer and "Open with" read them from there. The file name
// and the profile folder stay the same.
// Usage: node branding/brand.js <program.exe> <version>
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { Data, NtExecutable, NtExecutableResource, Resource } from "resedit";

const [file, version] = process.argv.slice(2);
if (!file || !/^\d+\.\d+\.\d+$/.test(version))
  throw Error("Usage: node branding/brand.js <program.exe> <version>");

const exe = NtExecutable.from(readFileSync(file));
const resources = NtExecutableResource.from(exe);

const [info] = Resource.VersionInfo.fromEntries(resources.entries);
const [language] = info.getAllLanguagesForStringValues();
const numbers = version.split(".").map(Number);
info.setFileVersion(...numbers, 0, language.lang);
info.setProductVersion(...numbers, 0, language.lang);
info.setStringValues(language, {
  FileDescription: "SugarChat",
  ProductName: "SugarChat",
  CompanyName: "SugarChat",
  FileVersion: version,
  ProductVersion: version,
  InternalName: basename(file),
  OriginalFilename: basename(file),
});
info.outputToResourceEntries(resources.entries);

const [group] = Resource.IconGroupEntry.fromEntries(resources.entries);
const icon = Data.IconFile.from(
  readFileSync(new URL("../sugar.ico", import.meta.url)),
);
Resource.IconGroupEntry.replaceIconsForResource(
  resources.entries,
  group.id,
  group.lang,
  icon.icons.map((i) => i.data),
);

resources.outputResource(exe);
writeFileSync(file, Buffer.from(exe.generate()));
