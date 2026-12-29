# 随行点检

随行点检是一个可离线使用的出行物品清单 PWA。模板按出差、登山、露营等场景维护最小物品集合，可在创建清单时自由组合；清单、勾选状态、备注和自定义模板只保存在当前设备的浏览器本地存储中，不会上传。

- 在线使用：<https://yangk.github.io/travel-packcheck/>
- 安装方式：iPhone 使用 Safari 打开链接，分享菜单选择“添加到主屏幕”

## 本地开发

```bash
npm start   # http://127.0.0.1:5173
npm test    # 模型单元测试
```

站点源码位于 `web/`，无构建步骤。

## GitHub Pages 部署

推送到 `main` 后，GitHub Actions 会先运行测试，再自动把 `web/` 目录发布到 GitHub Pages；部署时会用提交 SHA 自动生成离线缓存版本。部署配置见 `.github/workflows/pages.yml`。
