# Change: 口述业绩语音输入去插件化——录音上传 + mono 转发美丽俱乐部 ASR

## Why

口述业绩登记页(M4-C,`staffapp/pages/performance/register.vue`)的语音输入依赖微信「同声传译」插件(WechatSI,`manifest.json` plugins 声明,`utils/voice.ts` requirePlugin)。2026-12-11 微信开发者工具实测报「插件 wx069ba97219766d99 version 0.3.5 获取不到插件内容」——小程序管理后台尚未添加该插件,语音入口在工具与真机均不可用。

与此同时,美丽俱乐部(meiliclub)已有成熟的服务端 ASR 链路可复用:

- `POST /assistant/asr`:multipart 上传音频 → 转写文本(≤10MB,格式白名单,限流 20/min,`OptionalUserJwtAuthGuard` 免登录可用);
- `AsrConfigService`:平台参数「语音识别接入」解析链,默认模型 `qwen3-asr-flash`(OpenAI 兼容 audio/transcriptions);
- 自家 miniapp 已有同款交互实现(`useAssistantVoice.ts`:uni.getRecorderManager 录 mp3 ≤60s → 松手上传 → 文本回填)。

改为录音上传 + 服务端转写后,**不再依赖微信插件**(后台无需添加,`manifest.json` 删除声明即根治报错),且 ASR 配置与美丽俱乐部共用一份。

## What Changes

### server(本仓)

- **员工端语音转写端点**:`staff/controller/app/bx.ts` 新增 `POST /app/staff/bx/voice/transcribe`(员工 token 鉴权,只验登录不消费范围),接收 mp3 音频文件(`@Files()`),校验大小(≤10MB)与格式(mp3),经 axios FormData 转发美丽俱乐部 `/assistant/asr`,返回 `{ text }`。转发逻辑在 `staff/service/voice.ts`(新文件)。
- **地址配置**:`MEILICLUB_API_URL` 从环境变量读取(复用 `src/comm/load-env.ts`),本地 `.env` 填 `http://127.0.0.1:3030`;**未配置 = fail-closed**(返回「语音识别未开放」文案,不外发任何数据)。staging 环境再加 `isStaging()` 兜底拦截(见 design):staging 默认不配该变量,语音天然不可用,不把测试环境录音发往外部。
- 超时 20s(上游美丽俱乐部内部 15s,留转发余量);上游 400 透传中文文案,502/网络错统一映射「语音识别失败,请重试或改用文字输入」。

### staffapp

- **`utils/voice.ts` 重写**:去掉 requirePlugin("WechatSI"),改为 `uni.getRecorderManager()` 录 mp3(`duration: 60000`)→ 松手 `uni.uploadFile` 上传新端点。对外契约:`{ supported, start, stop }` + 回调 `{ onStart, onTranscribing, onFinal, onError }`;授权拒绝引导 `openSetting`(沿用美丽俱乐部模式);<800ms 视为说话太短丢弃。
- **交互变化**:录音过程**不再有实时逐字临时文本**(服务端整段转写,无 partial);按住=录音中,松手=转写中(新 `onTranscribing` 回调,页面复用 `draftBusy` 展示),转写完成得全文后照旧走小芬草稿(`mallPerformanceDraft`)。
- **`manifest.json`**:删除 `mp-weixin.plugins.WechatSI` 声明(根治「获取不到插件内容」报错)。
- `pages/performance/register.vue`:移除 `onPartial` 实时文本逻辑,接入新回调;H5 仍 `supported=false` 隐藏语音入口(录音兼容性参差,生产仅小程序)。

### meiliclub(归属仓,零改动)

- `/assistant/asr` 现成可用;仅要求部署前提:mono 生产可访问美丽俱乐部生产 API(地址由运维填 `MEILICLUB_API_URL`),且其平台参数已绑定语音识别接入。

## Impact

- Affected specs: `staff-voice-transcribe`(新能力)
- Affected code:
  - server 修改:`staff/controller/app/bx.ts`(加端点);新增 `staff/service/voice.ts`(转发);`server/.env.example`(加 `MEILICLUB_API_URL` 注释行)
  - staffapp 修改:`utils/voice.ts`(重写)、`manifest.json`(删插件声明)、`pages/performance/register.vue`(回调适配)
  - EPS 重生成:`staffapp/build/cool/eps.json`、`eps.d.ts`(新端点收录后随 commit;语音上传不走 service 封装,EPS 收录仅为类型完整)
- 复用不改:员工 token 守卫(`staff/service/guard.ts`)、口述草稿链路(`mallPerformanceDraft` → `staffAddPerformance`)、美丽俱乐部 `/assistant/asr` 与 `AsrConfigService`(该仓现成)
- 不做:实时流式识别(端侧 partial)、其他业务页的语音入口扩展(目前仅口述业绩用)、H5 录音支持、美丽俱乐部侧任何变更
- 部署前提(非本变更代码):生产 `MEILICLUB_API_URL` 由运维在部署环境注入;美丽俱乐部平台参数「语音识别接入」已绑定并启用
