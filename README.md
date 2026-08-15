# 顺手补

顺手补是一款面向家庭场景的协同补货微信小程序。家里米、油、纸巾、牛奶、鸡蛋等生活用品快没了，家庭成员可以一键发布补货提醒，其他家人同步看到后认领购买，避免重复买、漏买和反复沟通。

## 核心功能

- 微信登录
- 创建家庭
- 邀请码加入家庭
- 退出当前家庭并加入新家庭
- 发布补货任务
- 家人认领购买
- 取消认领
- 标记已买到
- 补货历史记录
- 常用物品快捷添加
- 云数据库存储家庭、成员、任务和记录

## 项目结构

```text
.
├── app.js
├── app.json
├── app.wxss
├── env.js
├── pages/
│   ├── index/
│   ├── family/
│   ├── history/
│   └── mine/
├── utils/
│   ├── cloudApi.js
│   └── store.js
├── cloudfunctions/
│   ├── login/
│   ├── createFamily/
│   ├── joinFamily/
│   ├── getHomeData/
│   ├── getHistoryData/
│   ├── addSupplyTask/
│   ├── claimSupplyTask/
│   ├── cancelClaim/
│   ├── completeSupplyTask/
│   └── debugCloud/
└── sitemap.json
```

## 云开发配置

当前项目使用微信云开发：

- 云环境 ID：
- 小程序 AppID：

需要在云开发数据库中创建以下集合：

- `users`
- `families`
- `family_members`
- `supply_tasks`
- `common_items`

云函数目录在 `cloudfunctions/`，上传时请在微信开发者工具中逐个右键云函数目录，选择“上传并部署：云端安装依赖”。

## 本地运行

1. 打开微信开发者工具。
2. 导入本项目目录。
3. 确认项目类型为“小程序”。
4. 确认 `project.config.json` 中的 `cloudfunctionRoot` 为 `cloudfunctions/`。
5. 在云开发控制台创建数据库集合。
6. 上传并部署所有云函数。
7. 编译预览。

## GitHub 说明

仓库不会提交以下内容：

- `node_modules/`
- `.DS_Store`
- `project.private.config.json`
- `.env` 或其他密钥文件
- 本地缓存和构建产物

如果云函数缺少依赖，请进入对应云函数目录执行依赖安装，或在微信开发者工具中使用“云端安装依赖”。

## 自有服务器 + MySQL 配置

项目已经新增 `server/` 目录，可用 Node.js + Express + MySQL 替代微信云函数。

### 1. 初始化 MySQL

在服务器 MySQL 中执行：

```bash
mysql -uroot -p < server/sql/schema.sql
```

如需创建独立账号，可参考：

```sql
CREATE USER 'shunshoubu'@'%' IDENTIFIED BY '你的强密码';
GRANT ALL PRIVILEGES ON shunshoubu.* TO 'shunshoubu'@'%';
FLUSH PRIVILEGES;
```

### 2. 配置后端环境变量

```bash
cd server
cp .env.example .env
npm install
```

编辑 `server/.env`：

```env
PORT=3000
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=shunshoubu
MYSQL_PASSWORD=你的数据库密码
MYSQL_DATABASE=shunshoubu
WECHAT_APP_ID=wxdb3451dff599b6fe
WECHAT_APP_SECRET=你的小程序 AppSecret
SERVER_SESSION_SECRET=一串足够长的随机字符串
```

启动：

```bash
npm run start
```

建议用 `pm2` 或 systemd 常驻运行，并用 Nginx 反向代理到 HTTPS 域名。

### 3. 配置小程序请求地址

编辑根目录 `env.js`：

```js
API_BASE_URL: "https://你的域名.com"
```

微信小程序正式版必须使用 HTTPS，并且需要在微信公众平台后台添加：

- 开发管理
- 开发设置
- 服务器域名
- request 合法域名：`https://你的域名.com`

### 4. 接口说明

小程序现在会请求后端这些接口：

- `POST /api/login`
- `POST /api/createFamily`
- `POST /api/joinFamily`
- `POST /api/leaveFamily`
- `POST /api/getHomeData`
- `POST /api/getHistoryData`
- `POST /api/addSupplyTask`
- `POST /api/claimSupplyTask`
- `POST /api/cancelClaim`
- `POST /api/completeSupplyTask`
- `POST /api/debugCloud`

`GET /health` 可用于检查服务是否在线。
