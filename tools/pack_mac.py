# Packs Ритм.app into a zip (keeps unix permissions, used for updates)
# and a .dmg disk image (ISO 9660 + Rock Ridge — macOS mounts it like a regular disk image).
import io
import os
import sys
import zipfile

import pycdlib

out, ver = sys.argv[1], sys.argv[2]
app = os.path.join(out, 'Ритм.app')

# --- zip for GitHub updates ---
zpath = os.path.join(out, 'Ritm-macOS.zip')
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for root, dirs, files in os.walk(app):
        dirs.sort()
        rel = os.path.relpath(root, out)
        zi = zipfile.ZipInfo(rel + '/')
        zi.external_attr = (0o40755 << 16) | 0x10
        z.writestr(zi, b'')
        for f in sorted(files):
            p = os.path.join(root, f)
            zi = zipfile.ZipInfo(os.path.join(rel, f))
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = (0o100000 | (os.stat(p).st_mode & 0o777)) << 16
            with open(p, 'rb') as fh:
                z.writestr(zi, fh.read())

# --- dmg ---
readme = ('Ритм — личный планер, версия %s\n\n'
          '1. Перетащите «Ритм» в папку «Программы» (Applications).\n'
          '2. Первый запуск: в «Программах» нажмите на «Ритм» правой кнопкой → «Открыть» → «Открыть».\n'
          '   Если macOS всё равно не открывает: Системные настройки → Конфиденциальность и безопасность →\n'
          '   внизу сообщение про «Ритм» → «Всё равно открыть».\n'
          '3. Данные хранятся в папке ~/Library/Application Support/Ritm\n' % ver).encode('utf-8')

iso = pycdlib.PyCdlib()
iso.new(interchange_level=4, rock_ridge='1.09', joliet=3, vol_ident='RITM')
keep = []
counter = [0]


def short(is_dir):
    counter[0] += 1
    return ('D%06d' % counter[0]) if is_dir else ('F%06d.;1' % counter[0])


def add_tree(src, iso_dir, jol_dir):
    for name in sorted(os.listdir(src)):
        p = os.path.join(src, name)
        j = jol_dir.rstrip('/') + '/' + name[:64]
        if os.path.isdir(p):
            d = iso_dir.rstrip('/') + '/' + short(True)
            iso.add_directory(d, rr_name=name, joliet_path=j, file_mode=0o40755)
            add_tree(p, d, j)
        else:
            with open(p, 'rb') as fh:
                data = fh.read()
            keep.append(data)
            iso.add_fp(io.BytesIO(data), len(data), iso_dir.rstrip('/') + '/' + short(False),
                       rr_name=name, joliet_path=j, file_mode=0o100000 | (os.stat(p).st_mode & 0o777))


iso.add_directory('/APP', rr_name='Ритм.app', joliet_path='/Ритм.app', file_mode=0o40755)
add_tree(app, '/APP', '/Ритм.app')
iso.add_symlink('/APPLIC.;1', rr_symlink_name='Applications', rr_path='/Applications', joliet_path='/Applications')
iso.add_fp(io.BytesIO(readme), len(readme), '/README.TXT;1', rr_name='Как установить.txt',
           joliet_path='/Как установить.txt', file_mode=0o100644)
dmg = os.path.join(out, 'Ритм.dmg')
iso.write(dmg)
iso.close()
print('zip', os.path.getsize(zpath), 'dmg', os.path.getsize(dmg))
