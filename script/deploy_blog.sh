#!/bin/sh
# 博客部署：编译打包前后端、上传服务器、解压，并重启后端服务。
#
# 服务器上需已配置 systemd 服务 blog_server（见 README），依赖与环境变量见 common.sh。
# 用法：./script/deploy_blog.sh

set -eu
. "$(dirname "$0")/common.sh"

# 按脚本位置定位到仓库根，在任意目录下执行均可
cd "$(dirname "$0")/.."

echo "==> 编译打包"
make release

echo "==> 上传到服务器"
upload blog.tar.gz

echo "==> 解压并重启服务"
# 运行中的服务以 blog/ 为工作目录，且用相对路径访问数据库，目录被替换后一律重启，不区分是否改动了后端。
# 程序启动后才崩溃时 restart 仍返回成功，故稍等片刻再确认服务状态。
remote "
    rm -rf blog/
    tar --warning=no-unknown-keyword -zxf blog.tar.gz
    systemctl restart blog_server
    sleep 2
    systemctl is-active --quiet blog_server || {
        echo '服务 blog_server 未正常运行：' >&2
        journalctl -u blog_server -n 20 --no-pager >&2
        exit 1
    }
"

echo "==> 博客部署完成"
