# 米游社签到（DSH 插件）

用米游社 APP 扫码登录，之后在 DSH 左侧栏「米游社签到」里一键签到，或者打开每日自动签到。

## 功能

- 米游社 APP 扫码登录，可加多个账号
- 游戏社区签到：原神、崩坏：星穹铁道、绝区零、崩坏3、未定事件簿、崩坏学园2、星布谷地（勾选结果会自动保存，下次打开保持不变）
- 每日自动签到：设定时间 + 随机延迟，在 `[时间, 时间 + 延迟]` 之间执行
- 每个角色单独显示结果（成功 / 已签到 / 跳过 / 失败 + 奖励 + 原因）
- 给 Agent 三个工具：`miyoushe_accounts`、`miyoushe_login`、`miyoushe_checkin`

## 环境要求

- DSH `^0.3.0-rc.2`（见 `package.json` 的 `engines.dsh`）
- 能访问 `passport-api.mihoyo.com`、`api-takumi.mihoyo.com` 等米游社接口

## 安装

1. 解压得到 `miyoushe-checkin/` 目录，里面应能看到 `package.json`、`index.js`、`client.js`。
2. 打开 DSH → 左侧 **Plugins** → **Add plugin**（添加插件）→ 选择这个目录。
3. 安装完成后，左侧栏会出现「米游社签到」图标；没有的话刷新页面。

## 使用

1. 点「扫码添加账号」→ 米游社 APP「我的 → 扫一扫」→ 手机上确认。
2. 勾选要签的游戏（默认原神 / 星铁 / 绝区零），点「立即签到」。
3. 需要每天自动跑：打开「每日自动签到」，设时间与随机延迟。

## 数据与隐私

- 账号凭证（stoken、cookie）只保存在本机 `~/.dsh/miyoushe-checkin/state.json`，不会发送到任何第三方。
- 插件只请求米游社官方接口，没有自建服务器。
- 想彻底删除：关掉插件后删除上面的文件即可。

## 已知限制

- 自动签到依赖 DSH 进程保持运行；关掉应用或电脑休眠期间不会执行。
- 遇到米游社人机验证（retcode 1034）时无法自动通过，需要到 APP 里手动签到一次。
- 接口签名盐值随米游社版本变化，官方更新后可能需要同步修改 `index.js` 里的常量。

## 第三方代码

界面里的二维码由 [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)（MIT，Kazuhiko Arase）生成，已内联进 `client.js`，版权声明保留在文件开头。