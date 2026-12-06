# 进度朗读 · Progress voice

DeepSeek Harness 的 Windows 离线语音插件。在 AI 调用工具时读出它发到聊天里的进度文字，并用短句提示一轮任务结束或需要确认。声音从运行 DSH 的 Windows 电脑播放，切到游戏等其他应用后也能继续听。

## 安装

需要 Windows 和 DeepSeek Harness 0.2.2-rc.5。下载并解压本仓库，或者执行 `git clone https://github.com/sqdcz/dsh-ProgressVoice.git`。在 DSH 打开 **设置 → 插件 → 添加插件**，选择解压后的仓库目录（包含 `package.json`），安装后启用。已有旧版时，用插件管理器更新或移除旧版后重新安装。若页面仍显示旧内容，刷新 DSH 窗口。

## 使用

- 在 **设置 → 进度朗读** 打开 **播报全部对话**。该开关立即保存，打开时也会恢复自动播报。关掉后回到之前选定的单会话，没有选定会话时停止播报。要避免在旁人能听到的场合播出聊天内容，可以暂停自动播报。
- 单独播报一个会话时，在它的聊天框输入 `/progress-voice on`。输入 `/progress-voice all` 开启所有对话，`/progress-voice off` 暂停当前播报范围。
- 设置页可调音色、语速和音量，点 **保存** 生效。设置试听使用所选音色和已保存的语速、音量，需要已选的播报会话处于打开状态。也可以在任意聊天输入 `/progress-voice preview yaoyao` 直接试听。
- 播放队列一次播一段。连续更新只保留最新一条待播进度，完成和确认提示优先。只处理新事件。会话的最终长回复使用短完成提示。

## 可选的华妍神经语音

慧慧 `huihui`、瑶瑶 `yaoyao`、康康 `kangkang` 使用系统安装的普通话语音。华妍 `huayan` 使用本机 Piper 神经合成，对普通话停顿和断句另有一种选择。

从插件目录运行以下命令，使用 **64 位 Python 3.10–3.13**（需自带 pip）。也可以给 `-Python` 传入完整 `python.exe` 路径。

```powershell
.\install-neural.ps1 -Python python.exe
```

安装器下载约 63 MB 的 Piper 模型，校验 SHA-256，并将模型、Python 依赖和运行配置写入 `%LOCALAPPDATA%\DSHProgressVoice`。默认使用 Hugging Face，连不上时可给命令加 `-UseMirror`。安装完成后，在设置选 **华妍**，或在任意聊天发送 `/progress-voice preview huayan`。安装需要联网，运行时语音文本由本机处理。Git 仓库与插件包均不附带模型。模型和运行时各自遵循上游许可。 [Piper](https://github.com/OHF-Voice/piper1-gpl) · [华妍模型](https://huggingface.co/rhasspy/piper-voices/tree/main/zh/zh_CN/huayan/medium)

## English

Progress voice reads out new work updates in DeepSeek Harness, plus short completion and input notices, on the Windows PC running the host. Download or clone this repository and install its directory in **Settings → Plugins → Add plugin**. In **Settings → Progress voice**, toggle **Read all conversations** to apply the change immediately. Use `/progress-voice on` for the current chat only, `/progress-voice all` for every chat, or `/progress-voice off` to pause. Choose a voice, speed, and volume in Settings, or use `/progress-voice preview yaoyao` to preview directly from chat.

Optional neural Mandarin voice: run `./install-neural.ps1 -Python python.exe` with 64-bit Python 3.10–3.13, then select **Huayan** or run `/progress-voice preview huayan`. The installer downloads the model and Piper dependencies outside the plugin. Speech then runs offline.

## Development

The repository root is a DSH bundle. `cordis.patch.yml` declares the Host entry and `package.json` exports the standalone Web Client half, icon and locales. Run `npm install`, `npm test`, and `npm pack --dry-run` to check the distribution. Changes to an installed local link may require reinstalling the bundle and refreshing the DSH window.
