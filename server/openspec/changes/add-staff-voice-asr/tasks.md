# Tasks: 口述业绩语音输入去插件化

## 1. OpenSpec

- [x] 1.1 提案文件(proposal/design/tasks/spec delta)就绪,`openspec validate add-staff-voice-asr --strict` 通过

## 2. server:语音转写转发

- [x] 2.1 `server/.env.example` 加 `MEILICLUB_API_URL` 注释行;本地 `.env` 填 `http://127.0.0.1:3030`
- [x] 2.2 新增 `staff/service/voice.ts`:`transcribeVoice`(员工校验外的大小/格式校验、isStaging 与配置缺失 fail-closed、axios FormData 转发 20s 超时、错误映射中文)
- [x] 2.3 `staff/controller/app/bx.ts` 加 `POST /voice/transcribe`(`@Files()` 收文件,token 守卫,薄控制器)
- [x] 2.4 jest 单测:配置缺失 / isStaging 拦截 / 大小格式校验 / 上游 400 透传与 502 映射(替身不真调)

## 3. staffapp:录音上传改造

- [x] 3.1 `manifest.json` 删 `mp-weixin.plugins.WechatSI` 声明
- [x] 3.2 `utils/voice.ts` 重写:getRecorderManager 录 mp3 ≤60s → uploadFile 新端点;契约 `{supported, start, stop}` + `{onStart, onTranscribing, onFinal, onError}`;授权拒绝引导 openSetting;<800ms 丢弃(顺修:模板 voiceSupported 未声明的既有 bug,语音入口此前从未显示)
- [x] 3.3 `pages/performance/register.vue`:移除 onPartial 实时文本,接入 onTranscribing(复用 draftBusy),按钮文案改「转写中…」

## 4. EPS 与联调

- [x] 4.1 主 checkout server 接管 8082 后重启 staffapp watch 与 admin,重生成 `build/cool/eps.json` / `eps.d.ts` 随 commit
- [x] 4.2 本地 meiliclub(3030)已在跑(22:38 起,dist 产物),平台参数「语音识别接入」确认已绑;端到端 curl 实测打穿:mono `POST /app/staff/bx/voice/transcribe` → `{"code":1000,"data":{"text":"顾客今天拿了两瓶精华液,登记一笔业绩。"}}`(调通中修两处:转发地址补全局前缀 `/api`;midway `@Files()` 的 data 是临时文件路径而非 Buffer,按路径读入;响应取包装层 `data.data.text`)
- [ ] 4.3 微信开发者工具确认「获取不到插件内容」报错消失(插件声明已删,待用户在工具里重开 dist/dev 产物确认)

## 5. 部署前提(运维,非本变更)

- [ ] 5.1 生产环境注入 `MEILICLUB_API_URL`(美丽俱乐部生产地址,mono 生产容器可达)
- [ ] 5.2 美丽俱乐部生产平台参数「语音识别接入」已绑定启用
