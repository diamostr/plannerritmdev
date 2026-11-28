// Embeds ritm.ico + version info into the Windows exe (pure JS, no Windows tools needed)
const fs = require('fs');
const ResEdit = require('resedit');
const PELibrary = require('pe-library');
const [exePath, icoPath] = process.argv.slice(2);
const exe = PELibrary.NtExecutable.from(fs.readFileSync(exePath));
const res = PELibrary.NtExecutableResource.from(exe);
const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, iconFile.icons.map(i => i.data));
const vi = ResEdit.Resource.VersionInfo.createEmpty();
vi.setFileVersion(1, 1, 0, 0, 1033);
vi.setProductVersion(1, 1, 0, 0, 1033);
vi.setStringValues({ lang: 1033, codepage: 1200 }, {
  FileDescription: 'Ритм — личный планер', ProductName: 'Ритм', CompanyName: 'Ритм',
  OriginalFilename: 'Ритм.exe', FileVersion: '1.1.0', ProductVersion: '1.1.0', LegalCopyright: '',
});
vi.outputToResourceEntries(res.entries);
res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('icon embedded');
