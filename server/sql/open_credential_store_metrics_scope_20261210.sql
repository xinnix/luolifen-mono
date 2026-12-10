-- H2a 门店健康度：meiliclub 凭据追加 query:store_metrics 接口作用域（2026-12-10）
-- lily-dev 已对凭据 id=5（appId=mall_6a534f6f75ba561c）执行；staging/prod 部署时
-- 按 meiliclub 凭据实际 appId 执行（NOT LIKE 守卫可重复执行）：
UPDATE open_app_credential
SET scopes = CONCAT(scopes, ',query:store_metrics')
WHERE appId = 'mall_6a534f6f75ba561c'
  AND scopes NOT LIKE '%query:store_metrics%';
