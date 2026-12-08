#!/usr/bin/env bash
# Chạy 1 lần trên VM Debian 12 mới (bằng user thường có sudo):  bash gcp/vm/setup.sh
# Việc làm: tạo swap 2GB, cài Docker, chỉnh sysctl nhẹ cho RAM thấp, bật log xoay vòng.
set -eu

echo "== Swap 2GB"
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi
echo 'vm.swappiness=20' | sudo tee /etc/sysctl.d/99-ta-tracker.conf >/dev/null
sudo sysctl --system >/dev/null

echo "== Docker"
if ! command -v docker >/dev/null; then
  sudo apt-get update -y
  sudo apt-get install -y ca-certificates curl gnupg git
  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/debian/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
    | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
  sudo usermod -aG docker "$USER"
fi
# Giới hạn log container để không đầy ổ đĩa 30GB
sudo mkdir -p /etc/docker
echo '{"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"}}' | sudo tee /etc/docker/daemon.json >/dev/null
sudo systemctl restart docker

echo "== Node (chỉ để chạy gen-keys.mjs)"
command -v node >/dev/null || { sudo apt-get install -y nodejs; }

echo
free -h; swapon --show
echo "Xong. Đăng xuất rồi đăng nhập lại SSH để dùng docker không cần sudo."
