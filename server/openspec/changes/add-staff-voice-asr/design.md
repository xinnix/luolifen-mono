# Design: 口述业绩语音输入去插件化(录音上传 + mono 转发 ASR)

## 1. 链路

```
staffapp register.vue(按住说话)
  │ uni.getRecorderManager().start({ format: 'mp3', duration: 60000 })
  ▼
松手 → uni.uploadFile POST {host}/app/staff/bx/voice/transcribe
       header: AuthorizationStaff(员工 token)
       file: 录音临时文件, name: file
  ▼
mono staff/controller/app/bx.ts → staff/service/voice.ts
  │ 1. 员工 token 校验(guard,不消费范围)
  │ 2. 大小 ≤10MB、格式 mp3 校验
  │ 3. isStaging() 拦截 + MEILICLUB_API_URL 缺失拦截(均 fail-closed)
  │ 4. axios FormData 转发 ${MEILICLUB_API_URL}/assistant/asr(timeout 20s)
  ▼
meiliclub /assistant/asr(现成,零改动)
  │ AsrConfigService → 平台参数「语音识别接入」(默认 qwen3-asr-flash)
  ▼
{ text } → mono 透传 → staffapp 回填 → mallPerformanceDraft(小芬草稿,链路不变)
```

## 2. 关键决策

### 2.1 为什么走 mono 转发而不是 staffapp 直连美丽俱乐部

- 员工端只认 `yima.luolifen.cn` 一个域名:直连美丽俱乐部要新增小程序 request 合法域名 + 美丽俱乐部公网暴露面;
- 鉴权归一:mono 端员工 token 已有完整守卫,美丽俱乐部 `/assistant/asr` 虽免登录可用,但直连等于把内部 ASR 代理暴露给公网匿名调用(限流 20/min 是唯一护栏);
- 音频经 mono 中转多一跳延迟(录音 ≤60s / ≤10MB,20s 超时余量内可接受)。

### 2.2 staging 数据安全(fail-closed 双保险)

staging 库是生产脱敏副本,员工录音属真实人声数据,不得发往外部服务:

1. **配置缺失拦截**:`MEILICLUB_API_URL` 未配置 → 直接返回「语音识别未开放,请手动填写」,不发起任何外呼。staging 部署默认不配该变量。
2. **`isStaging()` 兜底**:即使 staging 误配了地址,`src/comm/env.ts` 的 `isStaging()` 命中时同样拒绝外呼并记录日志(仅日志,不打敏感内容)。两道闸都过才转发。

### 2.3 错误映射(全中文,与美丽俱乐部文案对齐)

| 来源 | 场景 | 返回给员工 |
|---|---|---|
| mono 校验 | 未登录 | 沿用员工 token 守卫既有 401 行为 |
| mono 校验 | 文件 >10MB / 非 mp3 | 「录音过长」/「不支持的录音格式」 |
| 配置闸 | URL 未配 / isStaging | 「语音识别未开放,请手动填写」 |
| 上游 400 | 美丽俱乐部参数错(未配置 ASR 接入等) | 透传其 message(已是中文) |
| 上游 502 / 网络错 / 超时 | 转写失败 | 「语音识别失败,请重试或改用文字输入」 |

### 2.4 staffapp 契约(与美丽俱乐部 useAssistantVoice 对齐,搬契约不搬码)

- `createVoiceInput(options)` 返回 `{ supported, start, stop }` 不变;
- 回调:`onStart`(起录)、`onTranscribing`(松手,转写中)、`onFinal(text)`(转写全文,空串=没听清)、`onError(message)`;**删除 `onPartial`**(服务端整段转写无实时片段);
- 手势:按住起录 / 松手收音,<800ms 丢弃(「说话时间太短」);60s 到点自动收;
- 授权拒绝:录音 `onError` errMsg 命中 `/auth|deny|permission/i` → showModal 引导 `uni.openSetting`;
- `supported`:仅微信小程序端为真(录音 API 存在性探测),H5 为假隐藏入口(现状不变);
- 上传不经 EPS service 封装(`uni.uploadFile` 手拼 URL + token header),URL 从现有请求封装的 host 取。

### 2.5 register.vue 状态机

`holding`(按住中)→ 松手 → `draftBusy`(转写中 + 草稿请求,复用现有 ref,文案改「小芬转写中…」)→ `recognizedText` 展示全文 → 草稿回填。录音期间不再显示逐字临时文本。

## 3. 配置与部署

- 本地:`server/.env` 加 `MEILICLUB_API_URL=http://127.0.0.1:3030`;`.env.example` 加注释行。
- 生产:运维在部署环境注入美丽俱乐部生产 API 地址(**地址待定**,需 mono 生产容器可访问)。
- 美丽俱乐部侧:平台参数「语音识别接入」绑定已启用的 LLM 接入(DashScope,模型默认 `qwen3-asr-flash`);未绑定时上游返回 400「语音识别未配置」,mono 透传文案。

## 4. 测试要点

- 服务端:jest 直测 `voice.ts`(配置缺失 fail-closed、isStaging 拦截、大小/格式校验、上游 400/502 映射);转发本体用测试替身(不真调美丽俱乐部)。
- 联调:本地 meiliclub(3030)+ 平台参数绑定后,staffapp H5 管线走不通(语音入口隐藏),真机/工具端验证按住说话 → 全文 → 草稿;拒绝授权引导 openSetting。
