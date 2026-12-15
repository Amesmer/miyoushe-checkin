"""把 qrcode-generator 与 client.app.js 拼接成最终的 client.js。"""

import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
LIB = ROOT / 'vendor' / 'qrcode-generator.js'
APP = ROOT / 'client.app.js'
OUT = ROOT / 'client.js'

lib = LIB.read_text(encoding='utf-8')
app = APP.read_text(encoding='utf-8')

# 库的 UMD 尾巴在 factory 作用域里不会命中 module/exports 分支，var qrcode 留在作用域内。
header = """window.__ModuleLoader__.load({
  id: '@local/miyoushe-checkin',
  factory(require) {
    const React = require('react')
"""

footer = """
    return { inject: ['slots', 'locale'], apply }
  },
})
"""

OUT.write_text(header + lib + "\n" + app + footer, encoding='utf-8')
print(f'client.js: {OUT.stat().st_size} bytes')