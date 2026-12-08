// Sätter ikon och versionsinfo på Windows-exe utan Wine (resedit är ren JavaScript).
const path = require('path');
const fs = require('fs');
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const ResEdit = await import('resedit');
  const R = ResEdit.default || ResEdit;
  const exeName = ctx.packager.appInfo.productFilename + '.exe';
  const exePath = path.join(ctx.appOutDir, exeName);
  const exe = R.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = R.NtExecutableResource.from(exe);
  const ico = R.Data.IconFile.from(fs.readFileSync(path.join(__dirname, '..', 'assets', 'icon.ico')));
  const groups = R.Resource.IconGroupEntry.fromEntries(res.entries);
  const ids = groups.length ? groups.map((g) => g.id) : [1];
  for (const id of ids) R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, 1033, ico.icons.map((i) => i.data));
  const vi = R.Resource.VersionInfo.fromEntries(res.entries)[0] || R.Resource.VersionInfo.createEmpty();
  const v = ctx.packager.appInfo.version.split('.').map(Number);
  vi.setFileVersion(v[0], v[1], v[2], 0, 1033);
  vi.setProductVersion(v[0], v[1], v[2], 0, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, {
    FileDescription: 'Noixerus E-post', ProductName: 'Noixerus E-post', CompanyName: 'Noixerus',
    OriginalFilename: exeName, InternalName: 'Noixerus E-post', LegalCopyright: 'Noixerus',
    FileVersion: '0.10.51', ProductVersion: '0.10.51',
  });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log('  • ikon och versionsinfo satt på', exeName);
};
