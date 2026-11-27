<template>
    <cl-crud ref="Crud">
        <cl-row>
            <!-- 刷新按钮 -->
            <cl-refresh-btn />
            <!-- 新增按钮 -->
            <cl-add-btn />
            <!-- 删除按钮 -->
            <cl-multi-delete-btn />
            <cl-flex1 />
            <!-- 关键字搜索 -->
            <cl-search-key placeholder="搜索标签名称" :width="250" />
        </cl-row>

        <cl-row>
            <!-- 数据表格 -->
            <cl-table ref="Table" />
        </cl-row>

        <cl-row>
            <cl-flex1 />
            <!-- 分页控件 -->
            <cl-pagination />
        </cl-row>

        <!-- 新增、编辑 -->
        <cl-upsert ref="Upsert" />
    </cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
    name: "product-product-tag",
});

import { useCrud, useTable, useUpsert } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { reactive } from "vue";

const { service } = useCool();
const { t } = useI18n();

// 选项
const options = reactive({
    status: [
        { label: t("禁用"), value: 0, type: "danger" },
        { label: t("启用"), value: 1, type: "success" },
    ],
});

// cl-upsert
const Upsert = useUpsert({
    items: [
        {
            label: t("标签名称"),
            prop: "name",
            component: {
                name: "el-input",
                props: {
                    clearable: true,
                    placeholder: t("请输入标签名称")
                }
            },
            required: true,
        },
        {
            label: t("热度"),
            prop: "heat",
            component: {
                name: "el-input-number",
                props: {
                    min: 0,
                    placeholder: t("标签热度，越高越靠前")
                }
            },
            value: 0,
            required: true,
        },
        {
            label: t("状态"),
            prop: "status",
            component: {
                name: "el-radio-group",
                options: options.status
            },
            value: 1,
            required: true,
        }
    ]
});

// cl-table
const Table = useTable({
    columns: [
        { type: "selection" },
        {
            label: t("标签名称"),
            prop: "name",
            minWidth: 120,
            search: {
                component: {
                    name: "el-input",
                    props: {
                        placeholder: t("搜索标签名称")
                    }
                }
            }
        },
        {
            label: t("热度"),
            prop: "heat",
            minWidth: 100,
            sortable: "desc"
        },
        {
            label: t("状态"),
            prop: "status",
            minWidth: 100,
            dict: options.status,
        },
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
        { type: "op", align: "left", headerAlign: "left", buttons: ["edit", "delete"] },
    ],
});

// cl-crud
const Crud = useCrud(
    {
        service: (service.product as any).productTag,
    },
    (app) => {
        app.refresh();
    },
);

// 刷新
function refresh(params?: any) {
    Crud.value?.refresh(params);
}
</script>

<style lang="scss" scoped>
// 样式可以根据需要添加</style>