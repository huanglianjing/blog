#!/bin/sh
# 文章部署：打包 article 仓库、上传服务器、解压，并在服务器上转换文章写库、更新 sitemap.xml。
#
# 服务器上需已部署过博客程序（存在 /root/blog/），依赖与环境变量见 common.sh。
# 用法：./script/deploy_article.sh

set -eu
. "$(dirname "$0")/common.sh"

# article 仓库和本仓库平级，按脚本位置定位，在任意目录下执行均可
cd "$(dirname "$0")/../.."
[ -d article ] || fail "找不到文章目录 $(pwd)/article"

echo "==> 打包文章"
rm -f article.tar.gz
tar --exclude=article/.git -zcf article.tar.gz article

echo "==> 上传到服务器"
upload article.tar.gz

echo "==> 解压并转换文章"
# 先确认转换程序存在再删除旧文章
remote "
    [ -x blog/article_converter ] || { echo '服务器上找不到 blog/article_converter，请先部署博客' >&2; exit 1; }
    rm -rf article/
    tar --warning=no-unknown-keyword -zxf article.tar.gz
    ./blog/article_converter -src article -db data/db/blog.db -out data/article_html \
        -sitemap data/sitemap.xml -c blog/config/config.yaml
"

echo "==> 文章部署完成"
