import { type ModuleConfig, type Merge } from "/@/cool";
import { config } from "/@/config";
import { Plugins } from "./plugins";

// npm
import { Crud, locale } from "@cool-vue/crud";
import "@cool-vue/crud/dist/index.css";

// 调试、自定义crud
// import { Crud, locale } from '/~/crud/src';
// import '/~/crud/src/static/index.scss';

export default (): Merge<ModuleConfig, CrudOptions> => {
	return {
		order: 99,

		// 组件全注册
		components: Object.values(import.meta.glob("./components/**/*.{vue,tsx}")),

		// 配置参数，具体配置点 CrudOptions 查看
		options: {
			style: {
				table: {
					// 插件列表
					plugins: [],

					// 列默认配置
					column: {
						// 操作列统一宽度(容纳两个文字按钮 + 「更多」)
						opWidth: 160
					},

					// 右键菜单：空数组 = 全局关闭，防止通过表格右键"编辑/删除当前行"等
					contextMenu: []
				},
				form: {
					labelPosition: "top",
					// 插件列表
					plugins: [
						// 自动聚焦插件
						Plugins.Form.setFocus()
					]
				},
				search: {
					// 插件列表
					plugins: [
						// 自动添加搜索组件
						Plugins.Search.setAuto()
					]
				}
			},
			dict: {
				// 排序字段
				sort: {
					prop: "order",
					order: "sort"
				},
				// 按钮及提示文案
				label: locale[config.i18n.locale]
			}
		},

		// 安装
		install: Crud.install,

		label: "CRUD",
		description: "快速增删改查及一系列辅助组件",
		author: "COOL",
		version: "1.1.2",
		updateTime: "2024-12-31",
		doc: "https://vue.cool-admin.com/src/guide/plugins/crud.html",
		demo: "/demo/crud"
	};
};
