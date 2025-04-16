import { Config, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
const oss = require('ali-oss');
const path = require('path');
const sendToWormhole = require('stream-wormhole');
/**
 * 描述
 */
@Provide()
export class UserFileService extends BaseService {
  @Config('module.user')
  config;
  async uploadFromStream(readableStream) {
    console.log('enter alioss uploadFromStream');
    const { config } = this;
    const client = new oss(config.alioss);

    const stream = readableStream;
    // const extname = '.png'
    const extname = stream.filename
      ? path.extname(stream.filename).toLowerCase()
      : '.png'; //文件扩展名称
    const fileName =
      Date.now() + '_' + Number.parseInt(Math.random() * 10000 + '') + extname; //文件名
    let url = '';
    try {
      const r1 = await client.putStream(fileName, stream); //阿里云图片上传
      url = r1.url.replace('http', 'https'); //返回阿里云图片url 并替换为https
    } catch (e) {
      await sendToWormhole(stream);
    }
    return url;
  }
}
