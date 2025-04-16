import * as wx from './wx';
import * as upload_oss from './upload-oss';
import { BaseUpload, MODETYPE } from './upload';
type AnyString = string & {};
/**
 * 插件类型声明
 */
interface PluginMap {
  upload: BaseUpload;
  'upload-oss': upload_oss.CoolPlugin;
  wx: wx.CoolPlugin;
}
