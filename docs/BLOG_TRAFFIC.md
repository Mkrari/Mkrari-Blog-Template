# 博客累计统计

Supabase 持有全站和每篇文章的累计浏览量、全站访问次数及每日新增量。Umami 继续独立采集分析数据，其滚动统计不会覆盖累计数字。未配置 Supabase 时不展示组件。可设置 PUBLIC_BLOG_TRAFFIC=false 单独关闭。

## 安装

1. 在独立的 Supabase 项目中运行 `supabase/migrations/002_blog_traffic.sql`。每个项目对应一个站点。配置已有的 PUBLIC_SUPABASE_URL 与 PUBLIC_SUPABASE_ANON_KEY，前端只能使用可公开的密钥。将 siteURL 设置为正式站点。
2. 在仓库之外生成并保管至少 32 字节的高强度随机凭据，只在服务器保存该凭据文本的 SHA-256 十六进制摘要。可在本机私有目录执行以下 Node.js 命令。

```sh
node -e "const c=require('node:crypto'),s=c.randomBytes(32).toString('hex');require('node:fs').writeFileSync('traffic.key',s,{flag:'wx',mode:0o600});console.log(c.createHash('sha256').update(s).digest('hex'))"
```

3. 在 SQL 编辑器替换下方示例域名和摘要。全新站点可以使用零基数，已有归档的站点请先完成下节历史迁移。以下初始化只执行一次。

```sql
begin;
insert into blog_traffic.site(origin, backup_digest)
values ('https://example.org', '<替换为上一步的摘要>');
select blog_traffic.seed(jsonb_build_object(
  'untilMs',floor(extract(epoch from now()) * 1000)::bigint,
  'pageviews',0,'visits',0,'articles','{}'::jsonb,'approximateVisits',false
));
commit;
```

4. 部署静态网站，确认正式域名、统计组件和 Supabase 请求正常。仅从受信任的本机脚本向项目的 `/rest/v1/rpc/start_blog_traffic` 发起 POST，使用 apikey 请求头和 JSON 请求体中的 p_key。使用旧式匿名 JWT 时同时发送 Bearer 头。此接口按数据库时钟确定切换秒，重试不会重设切换时间。切换前页面只读。
5. 通过 `export_blog_traffic` 读取快照，按实际切换边界完成最后一次 `finalize_blog_history`。新站点可原样使用零基数并把 untilMs 设为 startedMs。完成后历史前缀锁定。禁止将 p_key 写入公开配置、前端、命令历史或仓库。

## 历史迁移和备份

- `scripts/traffic-history.mjs` 提供 historicalPrefix。按时间升序传入已经过期的月度归档、仍能整段查询的一次去重统计、公开文章路径列表和排他结束时间戳。输入区间使用毫秒级闭区间。分路径之和必须与全站吻合，时间缺口、重叠及重复路径会中止操作。历史记录不足时不虚构数值。
- 对有历史的站点，绑定来源后跳过零基数，使用 `finalize_blog_history` 以 p_key 和 p_history 完成首次导入。正式切换后重新汇总到 startedMs 前一毫秒，包括部署期间的旧统计。核实上游数据已到齐后再执行一次最终导入。导入只替换历史前缀，切换后的实时增量独立保存。
- 每月 2 日从本机 POST 调用 `export_blog_traffic`，使用 p_key 并以 verifyTraffic 校验。备份到仓库外并校验压缩回读。历史和增量各加一次，不再叠加 Umami 的后续月报。恢复前先在隔离项目验证，保留数据库表结构及独立的凭据副本。
- 统计表不授予匿名用户直接读写权限。页面仅用 get_blog_traffic 查询或 record_blog_view 提交一次导航。来源校验和短期频率限制降低滥用风险，不能彻底识别伪造流量。浏览器阻止脚本或请求时可能漏记。
- 真实文档加载与跨路径导航各记一次浏览。章节锚点、查询参数变化、轮询、标签切换和 24 小时内同一事件重试不增加浏览量。文章按规范路径的 SHA-256 摘要归集，改永久链接前先迁移对应计数。访问次数按同一浏览器连续 30 分钟无浏览重新计一次，跨午夜不重置。清除本地存储、更换设备或禁用存储可能重复计访问。
- 每次有流量时按周期清理过期事件和会话，不长期保存原始 IP、访客明细或完整 URL。日界线为 UTC+8。用 `node --test scripts/traffic.test.mjs` 测试归并及会话规则。
