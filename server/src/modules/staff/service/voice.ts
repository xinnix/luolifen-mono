import { Provide, Logger } from '@midwayjs/core';
import { ILogger } from '@midwayjs/logger';
import { CoolCommException } from '@cool-midway/core';
import { readFileSync } from 'fs';
import axios from 'axios';
import { isStaging } from '../../../comm/env';

/**
 * 员工端口述语音转写服务(add-staff-voice-asr)
 *
 * 收 staffapp 录音(mp3),转发美丽俱乐部 POST /assistant/asr 转写为文本,
 * 模型由美丽俱乐部平台参数「语音识别接入」决定(默认 qwen3-asr-flash)。
 * 音频与转写文本均不落库,只做中转。
 *
 * fail-closed 双闸(staging 库是生产脱敏副本,真人录音不得带出系统):
 * 1. staging 环境一律拒绝,即使地址已误配(src/comm/env.ts);
 * 2. MEILICLUB_API_URL 未配置拒绝,不发起任何外呼。
 * 两道闸都过才转发;错误统一映射中文文案。
 */

/** 单条录音上限:与美丽俱乐部 /assistant/asr 的 10MB 限制一致 */
const MAX_BYTES = 10 * 1024 * 1024;
/** 转发超时:上游内部 15s,留中转余量 */
const TIMEOUT_MS = 20000;

@Provide()
export class StaffVoiceService {
  @Logger()
  logger: ILogger;

  async transcribe(file: {
    data: Buffer | string;
    size?: number;
    filename?: string;
  }): Promise<{ text: string }> {
    // midway koa 的 @Files():data 是临时文件路径(midway-upload-files),真身按路径读入
    let audio: Buffer;
    if (typeof file?.data === 'string') {
      audio = readFileSync(file.data);
    } else {
      audio = Buffer.from(file?.data ?? Buffer.alloc(0));
    }
    // 闸 1:测试环境一律拒绝
    if (isStaging()) {
      throw new CoolCommException('语音识别未开放,请手动填写');
    }
    // 闸 2:未配置转发地址同样拒绝
    const base = (process.env.MEILICLUB_API_URL || '')
      .trim()
      .replace(/\/+$/, '');
    if (!base) {
      throw new CoolCommException('语音识别未开放,请手动填写');
    }
    if (!audio.length) {
      throw new CoolCommException('缺少录音文件');
    }
    if ((file?.size ?? audio.length) > MAX_BYTES) {
      throw new CoolCommException('录音过长(上限 10MB)');
    }
    const ext = (file?.filename?.split('.').pop() ?? '').toLowerCase();
    if (ext !== 'mp3') {
      throw new CoolCommException('不支持的录音格式');
    }

    // FormData 用 Node 原生实现,axios 1.x 直接支持。
    // 美丽俱乐部 API 有全局前缀 /api,MEILICLUB_API_URL 只填主机部分(如 http://127.0.0.1:3030)
    const form = new FormData();
    form.append('file', new Blob([audio], { type: 'audio/mpeg' }), 'voice.mp3');

    try {
      const res = await axios.post(`${base}/api/assistant/asr`, form, {
        timeout: TIMEOUT_MS,
      });
      // 美丽俱乐部有全局响应包装 {success, statusCode, data:{text}};兼容裸 {text} 形状
      const text = res.data?.data?.text ?? res.data?.text;
      if (typeof text !== 'string') {
        throw new Error('上游响应缺少 text 字段');
      }
      return { text };
    } catch (e: any) {
      const status = e?.response?.status;
      const message = e?.response?.data?.message;
      this.logger.warn(
        `语音转写失败: 上游 ${status ?? '无响应'} ${JSON.stringify(e?.response?.data)?.slice(0, 200) ?? ''} ${e?.message}`
      );
      // 上游 400 的 message 已是给人看的中文(如「语音识别未配置」),原样透传
      if (status === 400 && typeof message === 'string' && message) {
        throw new CoolCommException(message);
      }
      // 502 / 网络错 / 超时统一给兜底文案
      throw new CoolCommException('语音识别失败,请重试或改用文字输入');
    }
  }
}
