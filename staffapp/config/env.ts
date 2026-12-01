// 这个文件用了 import.meta，只能被应用代码引用。vite.config.ts 不要引入它（proxy.ts 是给 vite.config.ts 用的）。

// 是否线上测试环境：项目根目录放一个不入库的 .env.production.local，写
//   VITE_APP_ENV=staging
//   VITE_APP_HOST=https://测试域名
// HBuilderX 发行出来的就是连测试环境的版本；删掉这个文件再发行就是正式版。
// 测试地址只存在于那个文件里，源码和正式版产物里都没有它。
export const isStaging = import.meta.env.VITE_APP_ENV === "staging";

// 标了测试环境却没配测试地址时直接报错，避免带着“测试环境”的标识连到生产
if (isStaging && !import.meta.env.VITE_APP_HOST) {
	throw new Error(
		"测试环境缺少 VITE_APP_HOST，请在项目根目录的 .env.production.local 里配置测试域名"
	);
}
