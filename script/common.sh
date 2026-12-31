# 部署脚本的公共部分：校验环境变量、封装密码登录。由各部署脚本引入，不单独执行。
#
# 依赖 sshpass，服务器信息从环境变量读取：
#   BLOG_SERVER_IP        服务器 ip
#   BLOG_SERVER_USER      用户名
#   BLOG_SERVER_PASSWORD  密码

# 服务器上的部署目录，与 systemd、Nginx 配置中的路径一致
REMOTE_DIR=/root

fail() {
    echo "错误：$*" >&2
    exit 1
}

[ -n "${BLOG_SERVER_IP:-}" ] || fail "未设置环境变量 BLOG_SERVER_IP"
[ -n "${BLOG_SERVER_USER:-}" ] || fail "未设置环境变量 BLOG_SERVER_USER"
[ -n "${BLOG_SERVER_PASSWORD:-}" ] || fail "未设置环境变量 BLOG_SERVER_PASSWORD"
command -v sshpass >/dev/null 2>&1 || fail "未安装 sshpass"

# 密码经环境变量交给 sshpass，不出现在命令行参数（ps）里
export SSHPASS="$BLOG_SERVER_PASSWORD"
TARGET="${BLOG_SERVER_USER}@${BLOG_SERVER_IP}"

# macOS 的 tar 默认会打入 ._ 开头的元数据文件，关闭
export COPYFILE_DISABLE=1

# 以密码登录方式执行 ssh / scp；首次连接自动记录主机指纹，之后指纹变化则拒绝连接
with_password() {
    cmd=$1
    shift
    sshpass -e "$cmd" \
        -o StrictHostKeyChecking=accept-new \
        -o PubkeyAuthentication=no \
        -o NumberOfPasswordPrompts=1 \
        -o ConnectTimeout=10 \
        "$@"
}

# upload <本地文件>：上传到服务器的部署目录
upload() {
    with_password scp "$1" "${TARGET}:${REMOTE_DIR}/$1" ||
        fail "上传失败，请检查服务器 ip、用户名和密码"
}

# remote <命令>：在服务器的部署目录下执行，任一步失败即终止
remote() {
    with_password ssh "$TARGET" "set -e; cd ${REMOTE_DIR}; $1" || fail "服务器上执行失败"
}
