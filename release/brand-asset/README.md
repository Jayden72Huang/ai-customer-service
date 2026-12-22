# brand-asset · 共享品牌素材

这里是品牌图片的唯一源目录。`manifest.ts` 登记每个素材的编号、源文件、状态和适用产品形态，`brandSlots` 把界面位置映射到素材编号。

- `logos/explorations/`：历轮PNG与当前MIND细颗粒方形版。
- `logos/legacy/`：旧SVG与favicon，明确标记为兼容资源。
- `manifest.ts`：素材与用途的统一注册表，不在页面内散写路径。
- 浏览入口：`/brand-assets`；功能目录：`/modules`。

产品映射：官网hero、登录展示、后台品牌区、插件品牌区、报告封面 → `mind-fine-square`；访客挂件小尺寸入口暂用旧SVG。Replynth仍是工作名。PNG含字标、没有透明背景；复杂残影不等同于已经通过16px验收的favicon。

运行 `npm run sync:brand-assets` 将注册的源文件复制到 `public/brand-asset/`，并生成带SHA-256的公开素材映射。`npm run build` 会先执行同步。**不要编辑public中的副本。** 旧 `docs/brand/assets/` 文件保留相对符号链接，旧文档入口继续有效。

界面引用：从 `@/shared/brand-asset` 导入 `BrandArtwork`、`BrandIdentity` 或注册表。其他客户端读取同源 `/brand-asset/asset-map.json`，无需复制一套品牌常量。

更新素材：添加源文件 → 更新manifest的状态与slot → 同步 → 检查素材页、使用界面和小尺寸。替换采用版本化文件名，保留历史，不覆盖用户认可过的版本。
