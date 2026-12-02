import * as path from 'path';
import * as fs from 'fs';

/**
 * 加载本地开发的不入库配置（server/.env）
 *
 * 文件存在就加载，已存在的环境变量优先。容器里没有这个文件，环境变量由部署处注入
 * （测试环境见 deploy/staging/.env.example）。变量的含义见 .env.example。
 * 必须先于所有读 process.env 的模块执行：configuration.ts 的第一行 import 它。
 */
// Node 22.18+ 原生支持 require TS 文件(按 ESM 语义加载,如 mock 手测脚本),
// 该场景下模块作用域没有 __dirname,回退到 cwd(server 包根);
// 常规 CJS(watch/编译产物)下行为不变。
const base =
  typeof __dirname === 'string'
    ? path.join(__dirname, '..', '..')
    : process.cwd();
const envFile = path.join(base, '.env');
if (fs.existsSync(envFile)) {
  process.loadEnvFile(envFile);
}
