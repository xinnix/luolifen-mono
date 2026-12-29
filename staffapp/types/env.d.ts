/// <reference types="vite/client" />
/// <reference types="@dcloudio/types/uni-app/index.d.ts" />
/// <reference types="../build/cool/eps.d.ts" />
/// <reference types="../uni_modules/cool-ui/types/index.d.ts" />

/** vite.config.ts 注入：VITE_STAFF_MOCK=1 时为 true，默认 false。 */
declare const __MOCK__: boolean;

/** vite.config.ts 注入：构建期版本信息（见 utils/app-version.ts 的 AppVersion）。 */
declare const __APP_VERSION__: {
	version: string;
	sha: string;
	builtAt: string;
	dirty: boolean;
};

/** 微信小程序宿主全局；H5/编译时仅做 typeof 判断，不影响产线类型。 */
declare const wx: any;

declare module "*.vue" {
	import { DefineComponent } from "vue";
	// eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/ban-types
	const component: DefineComponent<{}, {}, any>;
	export default component;
}

declare module "virtual:ctx";
declare module "virtual:eps";
declare module "@dcloudio/vite-plugin-uni";
