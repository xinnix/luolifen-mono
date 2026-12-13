## ADDED Requirements

### Requirement: 员工端语音转写端点

`POST /app/staff/bx/voice/transcribe` SHALL 接受 mp3 音频文件(multipart,字段名 file),要求员工 token 鉴权(只验登录,不消费门店/品牌范围),校验大小 ≤10MB 与格式 mp3,经服务端转发美丽俱乐部 `POST /assistant/asr`,返回 `{ text }`(转写全文)。该端点 SHALL NOT 存储音频或转写文本。

#### Scenario: 员工上传录音得到全文

- **WHEN** 持有效员工 token 的员工上传一段 ≤10MB 的 mp3 录音
- **THEN** 响应 `{ text }` 为美丽俱乐部转写的全文,音频与文本不落库

#### Scenario: 超限文件被拒

- **WHEN** 上传文件超过 10MB 或格式非 mp3
- **THEN** 返回中文错误文案,不发起对外转发

### Requirement: 外呼 fail-closed

转写外呼 SHALL 满足:环境变量 `MEILICLUB_API_URL` 未配置时拒绝并返回「语音识别未开放,请手动填写」,不发起任何请求;`APP_ENV=staging` 时无论配置一律拒绝(staging 录音不得发往外部)。转发超时 20s,上游 400 的中文 message SHALL 透传,上游 502 / 网络错误 / 超时 SHALL 统一映射为「语音识别失败,请重试或改用文字输入」。

#### Scenario: 未配置地址的部署

- **WHEN** 部署环境未注入 `MEILICLUB_API_URL` 时调用端点
- **THEN** 返回「语音识别未开放,请手动填写」,无任何对外请求

#### Scenario: staging 环境一律拒绝

- **WHEN** `APP_ENV=staging` 且 `MEILICLUB_API_URL` 已误配时调用端点
- **THEN** 同样拒绝外呼并记录日志,音频不出服务

#### Scenario: 上游转写失败

- **WHEN** 美丽俱乐部返回 502 或请求超时
- **THEN** 端点返回「语音识别失败,请重试或改用文字输入」

### Requirement: 小程序端录音交互

staffapp 口述业绩页的语音输入 SHALL 去除 WechatSI 插件依赖(`manifest.json` 不再声明插件),改为 `uni.getRecorderManager()` 录 mp3(单次 ≤60s):按住起录、松手上传、<800ms 视为太短丢弃;录音过程无实时临时文本,松手后展示「转写中」状态,转写全文到达后回填并照旧走小芬草稿;麦克风授权被拒 SHALL 弹窗引导打开设置;H5 端 SHALL 隐藏语音入口(手动填写兜底)。

#### Scenario: 按住说话到草稿回填

- **WHEN** 员工在微信小程序按住麦克风说出业绩内容后松手
- **THEN** 页面先展示转写中状态,全文返回后回填展示并自动请求小芬草稿

#### Scenario: 插件报错不再出现

- **WHEN** 用微信开发者工具打开删除插件声明后的产物
- **THEN** 不再出现「获取不到插件内容」报错

#### Scenario: 拒绝麦克风授权

- **WHEN** 员工在小程序里拒绝麦克风授权后按住说话
- **THEN** 弹窗引导进入设置开启权限,不出现裸错误提示
