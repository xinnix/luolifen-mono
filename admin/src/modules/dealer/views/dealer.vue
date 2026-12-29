<template>
	<cl-crud ref="Crud">
		<cl-row>
			<!-- 刷新按钮 -->
			<cl-refresh-btn />
			<!-- 暂时隐藏：新增、删除等编辑按钮，仅支持刷新、查看
			<cl-add-btn />
			<cl-multi-delete-btn />
			-->
			<el-button type="primary" plain @click="goWecomSync">按当前品牌同步到企微</el-button>
			<cl-flex1 />
			<!-- 条件搜索 -->
			<cl-search ref="Search" />
		</cl-row>

		<cl-row>
			<!-- 数据表格 -->
			<cl-table ref="Table">
				<template #column-brandIds="{ scope }">
					<div class="flex gap-1">
						<el-tag v-for="brand in scope.row.brandIds.split(',')" :key="brand" size="small" effect="light">
							{{brandList.find(x => x.id === Number(brand))?.name}}
						</el-tag>
					</div>
				</template>
			</cl-table>
		</cl-row>

			<cl-row>
				<cl-flex1 />
				<!-- 分页控件 -->
				<cl-pagination />
			</cl-row>

			<!-- 新增、编辑 -->
		<cl-upsert ref="Upsert" />
	</cl-crud>

<!-- 登录账号管理弹窗 -->
<dealer-user-manager
	v-model:visible="userManagerVisible"
	:dealer-id="userManagerDealer?.id"
	:dealer-name="userManagerDealer?.name"
	:dealer-brand-ids="userManagerDealer?.brandIds?.split(',')"
/>
</template>

<script lang="ts" setup>
defineOptions({
	name: "dealer-dealer",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { Plugins } from "/#/crud";
import { onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { useUserStore } from "/@/modules/base/store/user";
import { ElMessage, ElMessageBox } from "element-plus";
import MapPicker from '../components/map-picker.vue';
import DealerUserManager from '../components/dealer-user-manager.vue';
const { service } = useCool();
const { t } = useI18n();
const router = useRouter();
const brandList = ref<any[]>([]);
const curUserDealer = ref();
const user = useUserStore();

// 登录账号管理弹窗状态
const userManagerVisible = ref(false);
const userManagerDealer = ref<any>(null);

function openUserManager(row: any) {
	userManagerDealer.value = row;
	userManagerVisible.value = true;
}

// 当前选中的品牌（默认第一个可管理品牌）
const selectedBrand = ref<number | undefined>(undefined);

// 跳转到企微通讯录同步页，并带入当前品牌筛选
function goWecomSync() {
	const query: any = {};
	if (selectedBrand.value) query.brandId = String(selectedBrand.value);
	router.push({ path: "/wecom/org-sync", query });
}

// 品牌列表
async function loadBrandList() {
	try {
		const res = await service.brand.brand.list();
		brandList.value = res || [];
	} catch (error) {
		console.error("加载品牌列表失败:", error);
	}
}

// 按当前管理员可管理品牌过滤下拉选项（超管 / 未配置品牌 → 全部品牌）
function buildBrandOptions() {
	const userBrandIds = user.info?.brandIds;
	let opts = brandList.value.map((x: any) => ({
		label: x.name,
		value: x.id,
	}));
	if (userBrandIds && userBrandIds.length > 0) {
		opts = opts.filter((x: any) => userBrandIds.includes(String(x.value)));
	}
	return opts;
}

// 地址搜索API函数
async function searchAddressApi(queryString: string): Promise<any[]> {
	return new Promise((resolve, reject) => {
		// 确保高德地图API已加载
		if (typeof (window as any).AMap === 'undefined') {
			// 如果未加载，先加载高德地图API
			loadAmapForSearch(() => {
				performSearch(queryString, resolve, reject);
			});
		} else {
			performSearch(queryString, resolve, reject);
		}
	});
}

// 加载高德地图API（用于地址搜索）
function loadAmapForSearch(callback: () => void) {
	// 检查是否已有脚本标签
	if (document.querySelector('script[src*="webapi.amap.com"]')) {
		callback();
		return;
	}

	const script = document.createElement('script');
	script.src = 'https://webapi.amap.com/maps?v=2.0&key=11f5efb9906e839302e9ad457933bc88';
	script.onload = callback;
	script.onerror = () => {
		console.error('高德地图API加载失败');
	};
	document.head.appendChild(script);
}

// 执行搜索
function performSearch(queryString: string, resolve: (value: any[]) => void, reject: (reason?: any) => void) {
	(window as any).AMap.plugin('AMap.PlaceSearch', () => {
		const placeSearch = new (window as any).AMap.PlaceSearch({
			pageSize: 10,
			pageIndex: 1,
			city: '全国', // 全国范围搜索
			extensions: 'all' // 返回详细信息
		});

		placeSearch.search(queryString, (status: string, result: any) => {
			if (status === 'complete' && result.poiList && result.poiList.pois) {
				const suggestions = result.poiList.pois.map((poi: any) => ({
					value: poi.name,
					label: poi.name,
					location: [poi.location.lng, poi.location.lat],
					address: (poi.pname || '') + (poi.cityname || '') + (poi.adname || '') + (poi.address || ''),
					district: (poi.pname || '') + (poi.cityname || '') + (poi.adname || ''),
					name: poi.name,
					type: poi.type,
					tel: poi.tel || ''
				}));
				resolve(suggestions);
			} else {
				console.warn('地址搜索失败或无结果:', status, result);
				resolve([]);
			}
		});
	});
}
// 选项
const options = reactive({
	level: [
		{ label: t("总部"), value: 0 },
		{ label: t("区域"), value: 1 },
		{ label: t("门店"), value: 2 },
		// { label: t("三级"), value: 3 },
	],
	status: [
		{ label: t("禁用"), value: 0, type: "danger" },
		{ label: t("启用"), value: 1, type: "success" },
	],
});

// cl-upsert
const Upsert = useUpsert({
	items: [
		{
			label: t("编号"),
			prop: "dealerCode",
			component: { name: "el-input", props: { clearable: true, placeholder: t("最多20个字符，只能包含英文、数字、英文符号“.”，不能与已存在经销商编号重复"), } },
			span: 24,

			required: true,
		},
		{
			label: t("名称"),
			prop: "name",
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
			required: true,
		},
		{
			label: t("省市区"),
			prop: "cityPicker",
			component: {
				name: "cl-distpicker",
				props: {
					clearable: true
				}
			},
			hook: {
				bind(value, { form }) {
					// 将省市区信息合并到数组中，用于级联选择器显示
					return [form.province, form.city, form.district];
				},
				submit(value, { form, prop }) {
					// 提交时将数组分解为单独的字段
					console.log(value, 'value');
					const [province, city, district] = value || [];
					form.province = province;
					form.city = city;
					form.district = district;
					// 删除原始prop值
					form[prop] = undefined;
				}
			},
			span: 12,
			required: true,
		},
		// {
		// 	label: t("详细地址"),
		// 	prop: "address",
		// 	component: {
		// 		name: "el-autocomplete",
		// 		props: {
		// 			clearable: true,
		// 			placeholder: "请输入详细地址进行搜索",
		// 			valueKey: "value",
		// 			fetchSuggestions: async (queryString: string, callback: (suggestions: any[]) => void) => {
		// 				if (!queryString || queryString.length < 2) {
		// 					callback([]);
		// 					return;
		// 				}

		// 				try {
		// 					const suggestions = await searchAddressApi(queryString);
		// 					callback(suggestions);
		// 				} catch (error) {
		// 					console.error('地址搜索失败:', error);
		// 					callback([]);
		// 				}
		// 			},
		// 			onSelect: (item: any) => {
		// 				// 当选择地址时，通知地图组件更新
		// 				if (item.location) {
		// 					const [lng, lat] = item.location;
		// 					const locationData = {
		// 						lng: parseFloat(lng.toFixed(6)),
		// 						lat: parseFloat(lat.toFixed(6)),
		// 						address: item.address || item.value
		// 					};
		// 					// 更新地图选择器的值
		// 					Upsert.value?.setForm('location', locationData);
		// 					// 同时更新地址字段为完整地址
		// 					Upsert.value?.setForm('address', item.address || item.value);
		// 				}
		// 			}
		// 		},
		// 		// 自定义建议项模板
		// 		slots: {
		// 			default: ({ item }: { item: any }) => {
		// 				return `
		// 					<div class="search-suggestion-item">
		// 						<div class="suggestion-name">${item.name || item.value}</div>
		// 						<div class="suggestion-address">${item.district || item.address || ''}</div>
		// 					</div>
		// 				`;
		// 			}
		// 		}
		// 	},
		// 	span: 12,
		// 	required: true,
		// },
		{
			label: t("详细选址"),
			prop: "mapLocation",
			required: true,
			component: {
				vm: MapPicker,
				props: {
					placeholder: "点击选择位置",
					height: "300px"
				}
			},
			hook: {
				bind(value, { form }) {
					// 编辑模式下，从数据库数据构造地图组件需要的格式
					let locationData: any = null;

					// 优先使用经纬度信息
					if (form.longitude && form.latitude) {
						locationData = {
							lng: parseFloat(form.longitude),
							lat: parseFloat(form.latitude),
							address: form.address || ''
						};
					}
					// 兼容 coordinates 数组格式（坐标统一存为 [纬度, 经度]）
					else if (form.coordinates && Array.isArray(form.coordinates) && form.coordinates.length >= 2) {
						locationData = {
							lat: parseFloat(form.coordinates[0]),
							lng: parseFloat(form.coordinates[1]),
							address: form.address || ''
						};
					}

					console.log('编辑模式地图数据绑定:', { form, locationData });
					return locationData;
				},
				submit(value, { form, prop }) {
					// 提交时将地图选择的信息分解为各个字段（坐标统一存为 [纬度, 经度]）
					if (value && value.lng && value.lat) {
						form.longitude = value.lng.toString();
						form.latitude = value.lat.toString();
						form.coordinates = [value.lat, value.lng];

						// 更新地址信息（detailAddress 已废弃，只写 address）
						if (value.address) {
							form.address = value.address;
						}
					}
					// 删除原始prop值
					form[prop] = undefined;
				}
			},
			span: 24,
		},

		// {
		// 	label: t("状态"),
		// 	prop: "status",
		// 	component: { name: "el-radio-group", options: options.status },
		// 	value: 1,
		// 	required: true,
		// },


		// {
		// 	label: t("邮箱"),
		// 	prop: "email",
		// 	component: { name: "el-input", props: { clearable: true } },
		// 	span: 12,
		// },
		{
			label: t("联系人"),
			prop: "contact",
			required: true,
			component: { name: "el-input", props: { clearable: true } },
			span: 12,
		},
		{
			label: '手机号',
			span: 12,
			prop: 'phone',
			component: {
				name: 'el-input',
				props: {
					maxlength: 11
				}
			},
			// 自定义规则
			// 基础用法可参考：https://element-plus.gitee.io/zh-CN/component/form.html
			// 高级用法可参考：https://github.com/yiminghe/async-validator
			rules: [
				{
					required: true,
					validator: (rule, value, callback) => {
						if (value === '') {
							callback(new Error('手机号不能为空'));
						} else if (!/^1[3456789]\d{9}$/.test(value)) {
							callback(new Error('手机号格式错误'));
						} else {
							callback();
						}
					}
				}
			]
		},
		// {
		// 	label: t("营业执照"),
		// 	prop: "businessLicense",
		// 	component: {
		// 		name: "cl-upload",
		// 		props: {
		// 			limit: 1,
		// 			listType: "picture-card"
		// 		}
		// 	},
		// 	span: 12,
		// },

		// {
		// 	label: t("选择上级"),
		// 	prop: "parentId",
		// 	component: {
		// 		name: "cl-select",
		// 		props: {
		// 			tree: true,
		// 			labelKey: "name",
		// 			valueKey: "id",
		// 			checkStrictly: true,
		// 		}
		// 	},
		// 	span: 12,
		// },
		{
			label: t("是否为门店"),
			prop: "isStore",
			component: {
				name: "el-radio-group",
				options: [
					{ label: "否", value: 0 },
					{ label: "是", value: 1 }
				]
			},
			value: 1,
			span: 12,
			required: true,
		},
		{
			label: t("代理品牌"),
			prop: "brandIds",
			component: {
				name: "el-select",
				props: {
					multiple: true,
					clearable: true,
				},
				options: [],

			},
			required: true,
			span: 12,
		}
	],
	async onOpened(data) {
		console.log('表单打开，接收到的数据:', data);

		// 从后端拿到 brands
		brandList.value = await service.brand.brand.list({
			status: 1
		});

		curUserDealer.value = await service.dealer.dealer.info({
			id: user.info?.dealerId
		});

		// 设置品牌选项
		Upsert.value.setOptions("brandIds", curUserDealer.value.brandIds.map(x => {
			return { label: brandList.value.find(y => y.id + '' === x)?.name, value: x }
		}));


		console.log('编辑模式 - 表单数据详情:', {
			coordinates: data?.coordinates,
			address: data?.address,
			level: data?.level,
			isStore: data?.isStore
		});
	},
	async onSubmit(data, { next, close, done }) {
		if (data.id) {
			// 编辑模式
			if (Array.isArray(data.brandIds)) {
				data.brandIds = data.brandIds.join(',');
			}
			next(data);
		} else {
			// 新建模式：弹窗提示
			ElMessageBox.confirm('创建后，代理商初始账号为品牌代码+手机号，密码为手机号后六位', '提示', {
				confirmButtonText: '确定',
				cancelButtonText: '取消',
				type: 'warning',
			}).then(async () => {
				try {
					// 处理品牌ID
					if (Array.isArray(data.brandIds)) {
						data.brandIds = data.brandIds.join(',');
					}

					// 设置基本信息
					data.status = 1;


					// 自动设置上级经销商为当前用户的经销商
					data.parentId = user.info?.dealerId;

					// 地理位置信息验证
					if (!data.province || !data.city || !data.district) {
						ElMessage.warning('请选择完整的省市区信息');
						done();
						return;
					}

					if (!data.address) {
						ElMessage.warning('请填写详细地址');
						done();
						return;
					}

					await service.dealer.dealer.add(data);
					ElMessage.success('创建成功');
					close();
					Crud.value?.refresh();
				} catch (e: any) {
					ElMessage.error(e.message);
				}
				done();
			}).catch(() => {
				console.log('取消创建');
				done();
			});
		}
	},
});

// cl-table
const Table = useTable({
	columns: [
		{ label: t("编号"), prop: "dealerCode", minWidth: 120, align: "left" },
		{ label: t("名称"), prop: "name", minWidth: 120, align: "left" },
		// { label: t("上级"), prop: "parentName", minWidth: 140 },
		// 是否门店显示
		{
			label: t("是否门店"),
			prop: "isStore",
			minWidth: 100,
			formatter(row: any) {
				return row.isStore === 1 ? '是' : '否';
			}
		},
		{
			label: t("所在地区"),
			prop: "location",
			minWidth: 250,
			formatter(row: any) {
				const parts: string[] = [];
				if (row.province) parts.push(row.province);
				if (row.city) parts.push(row.city);
				if (row.district) parts.push(row.district);
				return parts.join('/');
			}
		},
		{ label: t("详细地址"), prop: "address", minWidth: 200, showOverflowTooltip: true },
		{
			label: t("坐标信息"),
			prop: "coordinates",
			minWidth: 150,
			formatter(row) {
				const coordinates = row.coordinates?.split(',');
				if (coordinates && coordinates.length === 2) {
					return `${parseFloat(coordinates[0]).toFixed(4)}, ${parseFloat(coordinates[1]).toFixed(4)}`;
				}
				return '-';
			}
		},
		{ label: t("联系人"), prop: "contact", minWidth: 100 },
		{ label: t("电话"), prop: "phone", minWidth: 140 },
		{
			label: t("状态"),
			prop: "status",
			minWidth: 80,
			// 只读展示状态，不再支持行内切换
			dict: options.status,
		}, {
			label: t("代理品牌"),
			prop: "brandIds",
			minWidth: 200,
			// formatter(row) {
			// 	if (row.brandIds) {
			// 		const brandIds = row.brandIds.split(",");
			// 		return brandList.value.filter((x: any) => brandIds.includes(x.id + "")).map((x: any) => x.name).join(",");
			// 	}
			// 	return "";
			// },

		},
		// {
		// 	label: t("导购邀请码"),
		// 	prop: "registerCode",
		// 	minWidth: 100,
		// },
		// 状态

		{
			label: t("创建时间"),
			prop: "createTime",
			minWidth: 170,
			sortable: "desc",
			component: { name: "cl-date-text" },
		},
		{
			label: t("更新时间"),
			prop: "updateTime",
			minWidth: 170,
			sortable: "custom",
			component: { name: "cl-date-text" },
		},
		{
			type: "op",
			align: "left",
			headerAlign: "left",
			buttons: [
				// 暂时隐藏：管理账号、编辑、删除，仅保留查看
				// {
				// 	label: t("管理账号"),
				// 	type: "warning",
				// 	onClick: ({ scope }) => {
				// 		openUserManager(scope.row);
				// 	}
				// },
				// "edit",
				// "delete",
				{
					label: t("查看"),
					type: "primary",
					onClick: ({ scope }) => {
						Crud.value?.rowInfo(scope.row);
					}
				},
			],
		},
	],

});

// cl-search
const Search = useSearch({
	items: [
		{
			label: t('名称'),
			prop: 'name',
			component: {
				name: 'el-input',
				props: {
					placeholder: t('请输入经销商名称'),
					clearable: true,
					onChange(value) {
						if (!value)
							Crud.value?.refresh({ name: null });
					},
				}
			}
		},
		{
			label: t('状态'),
			prop: 'status',
			component: {
				name: 'el-select',
				props: {
					placeholder: t('请选择状态'),
					clearable: true,
					onChange: (value: number | undefined) => {
						Crud.value?.refresh({ status: value });
					}
				},
				options: options.status
			}
		},
		// 品牌筛选
		{
			label: t('代理品牌'),
			prop: 'brandId',
			component: {
				name: 'el-select',
				props: {
					clearable: true,
					filterable: true,
					placeholder: t('请选择品牌'),
					onChange(val: any) {
						selectedBrand.value = val;
						Crud.value?.refresh({ brandId: val });
					},
				},
				options: [],
			},
			value: selectedBrand,
		},
	]
});

// cl-crud
const Crud = useCrud(
	{
		service: service.dealer.dealer,
		onDelete(selection, { next }) {
			ElMessageBox.confirm(
				`删除经销商数据会同步删除该经销商所有管理账号、美导、美容师，请确认是否继续？`,
				"特别提醒",
				{
					type: "warning",
				}
			)
				.then(() => {
					// 继续执行删除请求
					next({
						ids: selection.map((e) => e.id),
					});
				})
				.catch(() => null);
		},
	}
);

onMounted(async () => {
	console.log('mounted');
	brandList.value = await service.brand.brand.list();

	// 加载品牌列表并设置搜索栏默认品牌
	await loadBrandList();
	const brandOptions = buildBrandOptions();
	Search.value?.setOptions("brandId", brandOptions);
	if (brandOptions.length > 0) {
		selectedBrand.value = brandOptions[0].value;
		Search.value?.setForm("brandId", brandOptions[0].value);
	}

	// 等待用户信息加载完成后再刷新列表
	if (user.info?.dealerId) {
		Crud.value?.refresh({
			parentId: user.info.dealerId,
			brandId: selectedBrand.value,
		});
	} else {
		// 如果用户信息未加载，先获取用户信息
		await user.get();
		Crud.value?.refresh({
			parentId: user.info?.dealerId,
			brandId: selectedBrand.value,
		});
	}
});


</script>
