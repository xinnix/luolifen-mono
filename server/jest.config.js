/** M3-P0：mono 侧单测基建（此前无 spec 文件）；目前只承载货事件契约守护测试。
 * spec 放 test/（tsconfig 已排除该目录）：midway 文件探测器会 require src 下所有文件，
 * spec 放 src 会因 describe 未定义炸掉应用启动（本批实测教训）。 */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testMatch: ['**/*.spec.ts'],
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        // 对齐 server/tsconfig.json（esModuleInterop 必须关闭：base entity 等以
        // `import * as moment` 命名空间调用编写，开启 interop 会报 TS2349）
        tsconfig: 'tsconfig.json',
      },
    ],
  },
};
