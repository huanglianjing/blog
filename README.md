# 概述

本仓库为个人博客网站的前后端代码仓库

# 本地运行

```bash
# 1. 编译后端程序、转化文章，并在后台启动前后端服务（已在运行则跳过）
#    日志分别在 blog_dev/blog_server.log、blog_dev/vite.log
make dev

# 2. 浏览器打开网址 http://localhost:5173/

# 3. 停止后台的前后端服务并清理构建产物
make clean
```

# 博客部署

先设置以下环境变量，也可以在 ~/.bashrc 写好

```bash
export BLOG_SERVER_IP=服务器ip
export BLOG_SERVER_USER=用户名
export BLOG_SERVER_PASSWORD='密码'
```

执行脚本一次完成下面的全部步骤（依赖 `sshpass`，服务器信息从环境变量读取）：

```bash
./script/deploy_blog.sh
```

脚本每次都会重启后端服务。初次部署前需先在服务器上配置好下文的 systemd 服务。

也可以手动逐步执行：

```bash
# 1. 将前后端编译并打包至 blog.tar.gz
make release

# 2. 将 blog.tar.gz 传到服务器 /root 目录

# 3. 将 blog.tar.gz 解压
rm -rf blog/
tar --warning=no-unknown-keyword -zxf blog.tar.gz

# 4. 如果改动了后端，重启服务
systemctl restart blog_server
```

## systemd 服务

后端以 systemd 服务运行，具备开机自启、崩溃自动重启、日志统一管理等能力。

新建服务单元文件 `/etc/systemd/system/blog_server.service`：

```ini
[Unit]
Description=Blog backend server
After=network.target

[Service]
Type=simple
WorkingDirectory=/root/blog
ExecStart=/root/blog/blog_server -c config/config.yaml
Restart=on-failure
RestartSec=3
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
```

初次启用服务：

```bash
systemctl daemon-reload      # 重新加载单元文件
systemctl enable blog_server # 设置开机自启
systemctl start blog_server  # 启动服务
systemctl status blog_server # 查看运行状态
```

日常运维：

```bash
journalctl -u blog_server -f # 实时查看日志
```

## Nginx 配置

Nginx 配置放在 /etc/nginx/conf.d/blog.conf

```
server {
    listen 80;
    server_name huanglianjing.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name huanglianjing.com;

    ssl_certificate     /etc/nginx/huanglianjing.com_bundle.crt;
    ssl_certificate_key /etc/nginx/huanglianjing.com.key;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 1d;
    add_header Strict-Transport-Security "max-age=31536000" always;

    root /root/blog/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:6000;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    location = /sitemap.xml {
        alias /root/data/sitemap.xml;
    }

    gzip            on;
    gzip_vary       on;
    gzip_comp_level 6;
    gzip_min_length 1024;
    gzip_types      text/css text/plain text/xml application/javascript text/javascript
                    application/json application/xml image/svg+xml
                    model/gltf-binary application/octet-stream;

    location /assets/ {
        try_files $uri =404;
        add_header Cache-Control "public, max-age=31536000, immutable";
        add_header Strict-Transport-Security "max-age=31536000" always;
    }
    location = /index.html {
        add_header Cache-Control "no-cache";
        add_header Strict-Transport-Security "max-age=31536000" always;
    }
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

初次部署或修改配置后，需要重新加载 Nginx 配置

```bash
nginx -t
nginx -s reload
```

# 文章部署

执行脚本一次完成下面的全部步骤（环境变量同「博客部署」）：

```bash
./script/deploy_article.sh
```

也可以手动逐步执行：

```bash
# 1. 去到 article 仓库的父级目录，这里的 article 仓库和本仓库平级
cd ..

# 2. 将文章打包至 article.tar.gz
rm -f article.tar.gz
tar --exclude=article/.git -zcf article.tar.gz article

# 3. 将 article.tar.gz 传到服务器上

# 4. 将 article.tar.gz 解压
rm -rf article/
tar --warning=no-unknown-keyword -zxf article.tar.gz

# 5. 将 markdown 转为 html，写入数据库，同时更新 sitemap.xml
./blog/article_converter -src article -db data/db/blog.db -out data/article_html -sitemap data/sitemap.xml -c blog/config/config.yaml

```

# 更新 SSL 证书

以下为腾讯云平台申请和使用的 SSL 证书。

1. 打开 [SSL 证书](https://console.cloud.tencent.com/ssl)，点击申请免费证书（如果勾选了 `自动DNS验证` 则无需操作第二步）
2. 进入 [DNSPod 控制台](https://console.cloud.tencent.com/cns/detail/huanglianjing.com/records)，添加一条记录，粘贴对应的记录值
3. 回到 SSL 证书，在最新一条证书记录点击下载，选择 Nginx 类型
4. 将 crt 文件和 key 文件上传到服务器的 `/etc/nginx/` 目录下
5. 重启 Nginx： `nginx -s reload`
6. 在浏览器打开网站，检查证书的有效期
