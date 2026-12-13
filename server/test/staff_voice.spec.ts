import 'reflect-metadata';
import { CoolCommException } from '@cool-midway/core';

/**
 * 员工端口述语音转写(add-staff-voice-asr)单测:
 * fail-closed 双闸(staging / 未配置)、大小格式校验、上游错误映射。
 * axios 打桩,不真调美丽俱乐部;不连数据库。
 */

jest.mock('axios', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));
jest.mock('../src/comm/env', () => ({
  __esModule: true,
  isStaging: jest.fn(() => false),
}));

import axios from 'axios';
import { StaffVoiceService } from '../src/modules/staff/service/voice';
import { isStaging } from '../src/comm/env';

const mockedPost = axios.post as jest.Mock;
const mockedStaging = isStaging as jest.Mock;

function svc() {
  const s = Object.create(StaffVoiceService.prototype) as any;
  s.logger = { warn: jest.fn() };
  return s;
}

function mp3File(kb = 1) {
  return { data: Buffer.alloc(kb * 1024), size: kb * 1024, filename: 'voice.mp3' };
}

async function expectReject(p: Promise<any>, part: string) {
  await expect(p).rejects.toThrow(CoolCommException);
  await expect(p).rejects.toThrow(part);
}

beforeEach(() => {
  mockedPost.mockReset();
  mockedStaging.mockReturnValue(false);
  delete process.env.MEILICLUB_API_URL;
});

describe('fail-closed 双闸', () => {
  it('未配置 MEILICLUB_API_URL 时拒绝且不外呼', async () => {
    await expectReject(svc().transcribe(mp3File()), '语音识别未开放');
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('staging 一律拒绝(即使地址已配),音频不出服务', async () => {
    process.env.MEILICLUB_API_URL = 'http://127.0.0.1:3030';
    mockedStaging.mockReturnValue(true);
    await expectReject(svc().transcribe(mp3File()), '语音识别未开放');
    expect(mockedPost).not.toHaveBeenCalled();
  });
});

describe('文件校验', () => {
  beforeEach(() => {
    process.env.MEILICLUB_API_URL = 'http://127.0.0.1:3030/';
  });

  it('缺少文件拒绝', async () => {
    await expectReject(svc().transcribe(undefined as any), '缺少录音文件');
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('超过 10MB 拒绝', async () => {
    await expectReject(svc().transcribe(mp3File(10241)), '录音过长');
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('非 mp3 格式拒绝', async () => {
    await expectReject(
      svc().transcribe({ data: Buffer.alloc(10), filename: 'voice.aac' }),
      '不支持的录音格式'
    );
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('地址尾部斜杠被归一化后拼接全局前缀', async () => {
    mockedPost.mockResolvedValue({ data: { text: '今天登记了三单' } });
    await svc().transcribe(mp3File());
    expect(mockedPost).toHaveBeenCalledWith(
      'http://127.0.0.1:3030/api/assistant/asr',
      expect.any(FormData),
      expect.objectContaining({ timeout: 20000 })
    );
  });
});

describe('上游响应映射', () => {
  beforeEach(() => {
    process.env.MEILICLUB_API_URL = 'http://127.0.0.1:3030';
  });

  it('成功返回 text', async () => {
    mockedPost.mockResolvedValue({ data: { text: '客户拿了两瓶精华' } });
    const res = await svc().transcribe(mp3File());
    expect(res).toEqual({ text: '客户拿了两瓶精华' });
  });

  it('上游 400 透传中文 message', async () => {
    mockedPost.mockRejectedValue({
      response: { status: 400, data: { message: '语音识别未配置,请联系商家管理员' } },
    });
    await expectReject(svc().transcribe(mp3File()), '语音识别未配置');
  });

  it('上游 502 映射兜底文案', async () => {
    mockedPost.mockRejectedValue({
      response: { status: 502, data: { message: '语音识别失败,请重试或改用文字输入' } },
    });
    await expectReject(svc().transcribe(mp3File()), '请重试或改用文字输入');
  });

  it('网络错误(无响应)映射兜底文案', async () => {
    mockedPost.mockRejectedValue(new Error('ECONNREFUSED'));
    await expectReject(svc().transcribe(mp3File()), '请重试或改用文字输入');
  });

  it('上游响应缺少 text 视为失败', async () => {
    mockedPost.mockResolvedValue({ data: {} });
    await expectReject(svc().transcribe(mp3File()), '请重试或改用文字输入');
  });
});
